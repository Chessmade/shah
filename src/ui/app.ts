/** Состояние сайта и сборка экранов. Расчёты лежат в core, здесь только показ. */
import type { Color } from 'chess.js';
import { analyzeGame, findMistakes, type Analysis, type Mistake } from '../core/analyze';
import { chancesFor } from '../core/chances';
import { playLine, type LineStep } from '../core/exchange';
import type { GameRecord } from '../core/game';
import { pickVoices } from '../core/situation';
import { UciEngine } from '../core/uci';
import { workerTransport } from '../core/worker-transport';
import { currentLang, LANGS, setLang, t, type Lang } from '../i18n';
import { BoardView, type Arrow, type BoardState } from './board';
import { chart } from './chart';
import { h, icon } from './dom';
import { figurine, sanOf, squaresOf, turnOf } from './format';
import { home } from './home';
import { pieceSvg } from './pieces';
import { Trainer } from './trainer';

const ENGINE_URL = `${import.meta.env.BASE_URL}engine/stockfish-19-lite-single.js`;
const LINE_LENGTH = 8;

interface LineView {
  kind: 'punish' | 'better';
  steps: LineStep[];
  /** Сколько ходов варианта уже показано. */
  shown: number;
}

type AnalysisStatus =
  | { state: 'idle'; notice?: 'cancelled' | 'failed' }
  | { state: 'running'; phase: 'loading' | 'positions' | 'refining'; done: number; total: number };

export class App {
  private game: GameRecord | null = null;
  private draft = '';
  private ply = 0;
  private orientation: Color = 'w';
  private side: Color = 'w';
  private analysis: Analysis | null = null;
  private mistakes: Partial<Record<Color, Mistake[]>> = {};
  private selected: number | null = null;
  private line: LineView | null = null;
  private status: AnalysisStatus = { state: 'idle' };
  private abort: AbortController | null = null;
  private engine: UciEngine | null = null;
  private trainer: Trainer | null = null;
  private trainerBoard: BoardState | null = null;

  private board = new BoardView();
  private chances = h('div', { class: 'chances' });
  private caption = h('div', { class: 'caption', 'aria-live': 'polite' });
  private controls = h('div', { class: 'controls' });
  private panel = h('div', { class: 'panel' });
  private movesBox: HTMLElement | null = null;
  private chartHandle: ReturnType<typeof chart> | null = null;

  constructor(private readonly root: HTMLElement) {
    document.addEventListener('keydown', (e) => this.onKey(e));
    this.render();
  }

  // ——— Партия ———

  private openGame(game: GameRecord): void {
    this.leaveGame();
    this.game = game;
    this.render();
    window.scrollTo({ top: 0 });
  }

  private leaveGame(): void {
    this.abort?.abort();
    this.abort = null;
    this.trainer?.destroy();
    this.trainer = null;
    this.game = null;
    this.analysis = null;
    this.mistakes = {};
    this.selected = null;
    this.line = null;
    this.ply = 0;
    this.side = 'w';
    this.orientation = 'w';
    this.status = { state: 'idle' };
  }

  private goTo(ply: number): void {
    if (!this.game) return;
    if (this.line) {
      this.line.shown = Math.max(0, Math.min(this.line.steps.length, ply));
    } else {
      this.ply = Math.max(0, Math.min(this.game.moves.length, ply));
    }
    this.updateBoard();
  }

  private get position(): number {
    return this.line ? this.line.shown : this.ply;
  }

  private get lastPosition(): number {
    return this.line ? this.line.steps.length : (this.game?.moves.length ?? 0);
  }

  private onKey(e: KeyboardEvent): void {
    if (!this.game || this.trainer || e.ctrlKey || e.metaKey || e.altKey) return;
    if ((e.target as HTMLElement).closest?.('input, textarea, select')) return;
    const go: Record<string, () => void> = {
      ArrowLeft: () => this.goTo(this.position - 1),
      ArrowRight: () => this.goTo(this.position + 1),
      Home: () => this.goTo(0),
      End: () => this.goTo(this.lastPosition),
      Escape: () => this.line && this.closeLine(),
    };
    if (!go[e.key]) return;
    e.preventDefault();
    go[e.key]();
  }

  // ——— Разбор ———

  private getEngine(): UciEngine {
    if (!this.engine || this.engine.broken) {
      this.engine?.close();
      this.engine = new UciEngine(workerTransport(ENGINE_URL));
    }
    return this.engine;
  }

  private async analyze(): Promise<void> {
    const game = this.game;
    if (!game) return;
    const side = this.side;
    this.abort?.abort();
    const abort = new AbortController();
    this.abort = abort;
    const { signal } = abort;
    const report = (phase: 'loading' | 'positions' | 'refining', done: number, total: number) => {
      if (signal.aborted) return;
      const fresh = this.status.state !== 'running';
      this.status = { state: 'running', phase, done, total };
      if (fresh) this.renderPanel();
      else this.updateProgress();
    };

    try {
      report('loading', 0, 1);
      const engine = this.getEngine();
      await engine.whenReady();
      if (!this.analysis) await engine.newGame();
      const analysis =
        this.analysis ??
        (await analyzeGame(engine, game, { signal, onProgress: (d, n) => report('positions', d, n) }));
      if (signal.aborted) return;
      this.analysis = analysis;
      const found = await findMistakes(engine, game, analysis, side, {
        signal,
        onProgress: (d, n) => report('refining', d, n),
      });
      if (signal.aborted) return;
      this.mistakes[side] = found;
      this.status = { state: 'idle' };
      if (found.length) this.selectMistake(0);
      else this.renderPanel();
      this.updateBoard();
    } catch (error) {
      if (signal.aborted) return;
      console.error(error);
      this.engine?.close();
      this.engine = null;
      this.status = { state: 'idle', notice: 'failed' };
      this.renderPanel();
    }
  }

  private cancel(): void {
    this.abort?.abort();
    this.abort = null;
    this.status = { state: 'idle', notice: 'cancelled' };
    this.renderPanel();
  }

  private chooseSide(side: Color): void {
    if (side === this.side && this.orientation === side) return;
    this.side = side;
    this.orientation = side;
    this.selected = null;
    this.line = null;
    // Позиции уже посчитаны: для другой стороны остаётся только проверить её ошибки.
    if (this.analysis && !this.mistakes[side]) void this.analyze();
    else if (this.mistakes[side]?.length) this.selectMistake(0);
    this.renderPanel();
    this.updateBoard();
  }

  private selectMistake(index: number): void {
    const m = this.mistakes[this.side]?.[index];
    if (!m) return;
    this.selected = index;
    this.line = null;
    this.ply = m.ply;
    this.renderPanel();
    this.updateBoard();
  }

  private get mistake(): Mistake | null {
    return this.selected === null ? null : (this.mistakes[this.side]?.[this.selected] ?? null);
  }

  private openLine(kind: 'punish' | 'better'): void {
    const m = this.mistake;
    if (!m) return;
    const ucis = kind === 'punish' ? [m.move.uci, ...m.punishLine] : m.bestLine;
    const all = playLine(m.move.fenBefore, ucis, 40);
    const endsWithMate = all[all.length - 1]?.move.san.endsWith('#');
    // Не обрываем вариант посреди размена: показываем его до первого тихого хода.
    let end = LINE_LENGTH;
    while (end < all.length && /[x+]/.test(all[end].move.san)) end++;
    this.line = { kind, steps: endsWithMate ? all : all.slice(0, end), shown: 1 };
    this.renderPanel();
    this.updateBoard();
    this.showBoardOnScreen();
  }

  private closeLine(): void {
    this.line = null;
    this.renderPanel();
    this.updateBoard();
  }

  private startTraining(index: number): void {
    const game = this.game;
    const mistakes = this.mistakes[this.side];
    if (!game || !mistakes?.length) return;
    this.line = null;
    this.trainer = new Trainer({
      game,
      color: this.side,
      mistakes,
      startAt: index,
      engine: () => this.getEngine(),
      onBoard: (state) => {
        this.trainerBoard = state;
        this.board.set(state);
      },
      onExit: () => {
        this.trainer?.destroy();
        this.trainer = null;
        this.selectMistake(this.selected ?? 0);
        this.render();
      },
    });
    this.render();
    this.showBoardOnScreen();
  }

  private showBoardOnScreen(): void {
    const top = this.board.el.getBoundingClientRect().top;
    if (top < 0 || top > window.innerHeight * 0.5) {
      const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
      this.board.el.scrollIntoView({ block: 'start', behavior: calm ? 'auto' : 'smooth' });
    }
  }

  // ——— Показ ———

  private render(): void {
    const body = this.game
      ? h(
          'main',
          { class: `game${this.trainer ? ' training' : ''}` },
          h('div', { class: 'board-col' }, this.chances, this.board.el, this.controls, this.caption),
          this.panel,
        )
      : home({
          draft: this.draft,
          onDraft: (text) => (this.draft = text),
          onOpen: (game) => this.openGame(game),
        });
    this.root.replaceChildren(this.header(), body, this.footer());
    if (!this.game) return;
    this.renderControls();
    this.renderPanel();
    if (this.trainer) {
      this.trainer.refresh();
      if (this.trainerBoard) this.board.set(this.trainerBoard);
    } else {
      this.updateBoard();
    }
  }

  private header(): HTMLElement {
    const d = t();
    const dark = document.documentElement.dataset.theme === 'dark';
    return h(
      'header',
      { class: 'top' },
      h(
        'div',
        { class: 'top-in' },
        h(
          'button',
          {
            type: 'button',
            class: 'logo',
            onclick: () => {
              this.leaveGame();
              this.render();
            },
          },
          h('span', { class: 'logo-mark', html: pieceSvg('n', 'w') }),
          h('span', { class: 'logo-name' }, 'Шах'),
          h('span', { class: 'logo-tag' }, d.tagline),
        ),
        h(
          'div',
          { class: 'segmented langs', role: 'group', 'aria-label': d.language },
          LANGS.map((l) =>
            h(
              'button',
              {
                type: 'button',
                lang: l.code,
                'aria-label': l.name,
                'aria-pressed': String(l.code === currentLang()),
                onclick: () => this.changeLang(l.code),
              },
              l.short,
            ),
          ),
        ),
        h(
          'button',
          {
            type: 'button',
            class: 'icon-btn',
            'aria-label': dark ? d.theme.toLight : d.theme.toDark,
            onclick: () => {
              const next = dark ? 'light' : 'dark';
              document.documentElement.dataset.theme = next;
              localStorage.setItem('shah.theme', next);
              this.root.querySelector('header')?.replaceWith(this.header());
            },
          },
          icon(dark ? 'sun' : 'moon'),
        ),
      ),
    );
  }

  private changeLang(lang: Lang): void {
    setLang(lang);
    this.render();
  }

  private footer(): HTMLElement {
    const f = t().footer;
    const link = (href: string, text: string) => h('a', { href, target: '_blank', rel: 'noopener' }, text);
    return h(
      'footer',
      { class: 'bottom' },
      t().needsReview ? h('p', null, t().needsReview) : null,
      this.voicesAvailable ? this.voicesSwitch() : null,
      h(
        'p',
        null,
        // Адрес подставляет сборка на GitHub, поэтому он всегда ведёт на тот код, из которого собран сайт.
        ...(import.meta.env.VITE_SOURCE_URL ? [link(import.meta.env.VITE_SOURCE_URL, f.siteSource), ' · '] : []),
        `${f.engine} Stockfish 19 · `,
        link(`${import.meta.env.BASE_URL}engine/COPYING.txt`, f.license),
        ' · ',
        link('https://github.com/nmrugg/stockfish.js', f.source),
        ' · ',
        link(`${import.meta.env.BASE_URL}THIRD_PARTY.txt`, f.notices),
      ),
    );
  }

  private voicesSwitch(): HTMLElement {
    const box = h('input', { type: 'checkbox', checked: localStorage.getItem('shah.voices') !== 'off' });
    box.addEventListener('change', () => {
      localStorage.setItem('shah.voices', box.checked ? 'on' : 'off');
      this.renderPanel();
      this.updateBoard();
    });
    return h('label', { class: 'voices-switch' }, box, t().footer.voices);
  }

  private renderControls(): void {
    const d = t().board;
    const b = (name: Parameters<typeof icon>[0], label: string, onclick: () => void) =>
      h('button', { type: 'button', class: 'icon-btn', 'aria-label': label, title: label, 'data-act': name, onclick }, icon(name));
    this.controls.replaceChildren(
      b('first', d.first, () => this.goTo(0)),
      b('prev', d.prev, () => this.goTo(this.position - 1)),
      b('next', d.next, () => this.goTo(this.position + 1)),
      b('last', d.last, () => this.goTo(this.lastPosition)),
      b('flip', d.flip, () => {
        this.orientation = this.orientation === 'w' ? 'b' : 'w';
        this.updateBoard();
      }),
    );
  }

  private updateBoard(): void {
    const game = this.game;
    if (!game || this.trainer) return;
    const d = t();
    let fen: string;
    let lastMove: BoardState['lastMove'] = null;
    let arrows: Arrow[] = [];
    let marks: string[] = [];
    let text: string;

    if (this.line) {
      const { steps, shown, kind } = this.line;
      const step = steps[shown - 1];
      fen = step ? step.after : steps[0].before;
      if (step) lastMove = { from: step.move.from, to: step.move.to };
      const next = steps[shown]?.move;
      if (next) {
        const mine = next.color === this.side;
        arrows = [{ from: next.from, to: next.to, tone: kind === 'better' && mine ? 'good' : 'threat' }];
      }
      text = step ? figurine(step.move.san) : d.board.start;
    } else {
      const move = game.moves[this.ply - 1];
      fen = move ? move.fenAfter : game.startFen;
      if (move) lastMove = { from: move.from, to: move.to };
      text = move ? d.board.move(move.moveNo, move.color, figurine(move.san)) : d.board.start;
      const m = this.mistake;
      if (m) {
        const about = squaresOf(m.explanation);
        if (this.ply === m.ply) {
          arrows = [
            { from: m.move.from, to: m.move.to, tone: 'bad' },
            { from: m.bestUci.slice(0, 2), to: m.bestUci.slice(2, 4), tone: 'good' },
          ];
          if (about.when === 'before') marks = about.squares;
        } else if (this.ply === m.ply + 1) {
          const reply = m.punishLine[0];
          if (reply) arrows = [{ from: reply.slice(0, 2), to: reply.slice(2, 4), tone: 'threat' }];
          if (about.when === 'after') marks = about.squares;
        }
      }
    }

    this.board.set({ fen, lastMove, arrows, marks, orientation: this.orientation, label: `${d.board.label(turnOf(fen))} ${text}` });
    this.caption.replaceChildren(
      ...(this.line
        ? [
            h('strong', null, this.line.kind === 'punish' ? d.line.punish : d.line.better),
            h('span', null, text),
            h('button', { type: 'button', class: 'btn small', onclick: () => this.closeLine() }, d.line.back),
          ]
        : [h('strong', null, text)]),
    );
    this.caption.classList.toggle('in-line', Boolean(this.line));
    this.updateChances();

    const at = this.position;
    const disable = (act: string, off: boolean) =>
      ((this.controls.querySelector(`[data-act="${act}"]`) as HTMLButtonElement).disabled = off);
    disable('first', at === 0);
    disable('prev', at === 0);
    disable('next', at === this.lastPosition);
    disable('last', at === this.lastPosition);

    this.markCurrentMove();
    this.chartHandle?.setCurrent(this.ply);
  }

  private updateChances(): void {
    const d = t().board;
    // Внутри варианта своей оценки каждого хода нет: показываем оценку его начала.
    const m = this.mistake;
    let white: number | null = null;
    if (this.line && m) {
      const mine = this.line.kind === 'punish' ? m.chancesAfter : m.chancesBefore;
      white = this.side === 'w' ? mine : 100 - mine;
    } else if (this.analysis) {
      white = Math.round(chancesFor(this.analysis.evals[this.ply].score, 'w'));
    }
    const flipped = this.orientation === 'b';
    this.chances.classList.toggle('flipped', flipped);
    this.chances.classList.toggle('unknown', white === null);
    this.chances.style.setProperty('--white', `${white ?? 50}%`);
    this.chances.replaceChildren(
      h('span', { class: 'who' }, `${d.white}${white === null ? '' : ` ${white}%`}`),
      h('span', { class: 'bar', role: 'img', 'aria-label': white === null ? d.chancesUnknown : `${d.chances}: ${d.white} ${white}%, ${d.black} ${100 - white}%` }, h('i')),
      h('span', { class: 'who' }, `${white === null ? '' : `${100 - white}% `}${d.black}`),
    );
  }

  private renderPanel(): void {
    if (!this.game) return;
    this.chartHandle = null;
    if (this.trainer) {
      this.panel.replaceChildren(this.trainer.el);
      return;
    }
    this.panel.replaceChildren(
      ...(this.mistakes[this.side]
        ? [this.mistakeCard(), this.analysisCard(), this.chartCard(), this.movesCard()]
        : [this.analysisCard(), this.chartCard(), this.movesCard()]
      ).filter((x) => x !== null),
    );
    this.updateProgress();
  }

  private analysisCard(): HTMLElement {
    const d = t();
    const a = d.analysis;
    const game = this.game!;
    const running = this.status.state === 'running';
    const found = this.mistakes[this.side];
    const { White, Black } = game.headers;
    const known = (s?: string) => (s && s !== '?' ? s : null);
    const names = known(White) || known(Black) ? `${known(White) ?? d.board.white} – ${known(Black) ?? d.board.black}` : null;

    const sides = h(
      'div',
      { class: 'segmented sides', role: 'group', 'aria-label': a.whoAreYou },
      (['w', 'b'] as Color[]).map((c) =>
        h(
          'button',
          { type: 'button', 'aria-pressed': String(c === this.side), disabled: running, onclick: () => this.chooseSide(c) },
          h('span', { class: 'side-piece', html: pieceSvg('p', c) }),
          c === 'w' ? a.white : a.black,
        ),
      ),
    );

    return h(
      'section',
      { class: 'card setup' },
      h(
        'div',
        { class: 'card-head' },
        h('h2', { class: 'card-title' }, names ?? a.whoAreYou),
        h('button', { type: 'button', class: 'link', onclick: () => { this.leaveGame(); this.render(); } }, d.load.another),
      ),
      game.tookFirstOfMany ? h('p', { class: 'hint' }, d.load.firstOfMany) : null,
      names ? h('p', { class: 'hint' }, a.whoAreYou) : null,
      sides,
      running
        ? h(
            'div',
            { class: 'progress' },
            h('div', { class: 'progress-bar', role: 'progressbar', 'aria-valuemin': 0, 'aria-valuemax': 100 }, h('i')),
            h('p', { class: 'progress-text' }),
            h('button', { type: 'button', class: 'btn', onclick: () => this.cancel() }, a.cancel),
          )
        : null,
      this.status.state === 'idle' && this.status.notice
        ? h('p', { class: `notice ${this.status.notice}`, role: 'status' }, a[this.status.notice])
        : null,
      !running && !found
        ? h(
            'button',
            { type: 'button', class: 'btn primary wide', onclick: () => void this.analyze() },
            this.status.state === 'idle' && this.status.notice === 'failed' ? a.retry : a.start,
          )
        : null,
      !found ? h('p', { class: 'hint' }, a.note) : null,
    );
  }

  private updateProgress(): void {
    if (this.status.state !== 'running') return;
    const bar = this.panel.querySelector<HTMLElement>('.progress-bar');
    const text = this.panel.querySelector('.progress-text');
    if (!bar || !text) return;
    const { phase, done, total } = this.status;
    const a = t().analysis;
    const part = total ? done / total : 1;
    const percent = Math.round(phase === 'loading' ? 0 : phase === 'positions' ? part * 75 : 75 + part * 25);
    bar.style.setProperty('--done', `${percent}%`);
    bar.setAttribute('aria-valuenow', String(percent));
    text.textContent =
      phase === 'loading' ? a.loadingEngine : phase === 'positions' ? a.positions(done, total) : a.refining;
  }

  /** Реплики есть только на русском: казахские напишут отдельно. */
  private get voicesAvailable(): boolean {
    return currentLang() === 'ru';
  }

  private voiceLine(list: Mistake[], m: Mistake): HTMLElement | null {
    if (!this.voicesAvailable || localStorage.getItem('shah.voices') === 'off') return null;
    const spoken = pickVoices(list).get(m.ply);
    if (!spoken) return null;
    return h(
      'p',
      { class: 'voice' },
      h('span', { class: 'voice-icon', html: pieceSvg(spoken.piece, spoken.color) }),
      `«${spoken.text}»`,
    );
  }

  private mistakeCard(): HTMLElement | null {
    const d = t();
    const list = this.mistakes[this.side];
    if (!list) return null;
    if (list.length === 0) {
      return h('section', { class: 'card' }, h('h2', { class: 'card-title' }, d.analysis.none), h('p', null, d.analysis.noneText));
    }
    const m = this.mistake;
    const tabs = h(
      'div',
      { class: 'segmented tabs', role: 'group', 'aria-label': d.mistake.heading(list.length) },
      list.map((x, i) =>
        h(
          'button',
          { type: 'button', 'aria-pressed': String(i === this.selected), onclick: () => this.selectMistake(i) },
          h('b', null, i + 1),
          h('span', null, d.mistake.move(x.move.moveNo)),
        ),
      ),
    );
    if (!m) {
      return h('section', { class: 'card mistakes' }, h('h2', { class: 'card-title' }, d.mistake.heading(list.length)), tabs);
    }

    const best = figurine(m.bestSan);
    const reply = figurine(sanOf(m.move.fenAfter, m.punishLine[0]));
    const { title, text, rule } = d.explain(m.explanation, { best, reply });
    const lineBtn = (kind: 'punish' | 'better', label: string) =>
      h(
        'button',
        { type: 'button', class: `btn line-${kind}`, 'aria-pressed': String(this.line?.kind === kind), onclick: () => this.openLine(kind) },
        label,
      );
    return h(
      'section',
      { class: 'card mistakes' },
      tabs,
      this.voiceLine(list, m),
      h('h2', { class: 'mistake-title' }, title),
      h('p', { class: 'mistake-text' }, text),
      h(
        'dl',
        { class: 'facts' },
        h('div', { class: 'fact bad' }, h('dt', null, d.mistake.played), h('dd', null, figurine(m.move.san))),
        h('div', { class: 'fact good' }, h('dt', null, d.mistake.best), h('dd', null, best)),
        h(
          'div',
          { class: 'fact' },
          h('dt', null, d.mistake.chances),
          h('dd', null, `${m.chancesBefore}% → ${m.chancesAfter}%`),
        ),
      ),
      h('div', { class: 'actions pair' }, lineBtn('punish', d.mistake.whatNext), lineBtn('better', d.mistake.howBetter)),
      this.line ? this.lineMoves() : null,
      h('p', { class: 'rule' }, h('b', null, `${d.mistake.rule}. `), rule),
      h('button', { type: 'button', class: 'btn primary wide', onclick: () => this.startTraining(this.selected ?? 0) }, d.mistake.train),
    );
  }

  private lineMoves(): HTMLElement {
    const line = this.line!;
    return h(
      'div',
      { class: 'line-moves' },
      line.steps.map((s, i) =>
        h(
          'button',
          { type: 'button', 'data-step': i + 1, onclick: () => this.goTo(i + 1) },
          s.move.color === 'w' || i === 0
            ? h('small', null, `${s.before.split(' ')[5]}${s.move.color === 'w' ? '.' : '…'}`)
            : null,
          figurine(s.move.san),
        ),
      ),
    );
  }

  private chartCard(): HTMLElement | null {
    if (!this.analysis || !this.game) return null;
    const d = t();
    const { evals } = this.analysis;
    this.chartHandle = chart({
      points: evals.map((e, i) => {
        const m = this.game!.moves[i - 1];
        return {
          chances: chancesFor(e.score, this.side),
          label: m ? d.board.move(m.moveNo, m.color, figurine(m.san)) : d.board.start,
        };
      }),
      current: this.ply,
      mistakes: (this.mistakes[this.side] ?? []).map((m, i) => ({ ply: m.ply, name: d.chart.mistake(i + 1) })),
      ariaLabel: d.chart.label,
      onPick: (i) => this.leaveLineAndGo(i),
    });
    return h(
      'section',
      { class: 'card' },
      h('h2', { class: 'card-title' }, d.chart.title),
      h('p', { class: 'hint' }, d.chart.sub(this.side)),
      this.chartHandle.el,
    );
  }

  private leaveLineAndGo(ply: number): void {
    if (this.line) {
      this.line = null;
      this.renderPanel();
    }
    this.goTo(ply);
  }

  private movesCard(): HTMLElement {
    const d = t();
    const game = this.game!;
    const marked = new Map((this.mistakes[this.side] ?? []).map((m, i) => [m.ply, i + 1]));
    const rows: HTMLElement[] = [];
    let row: HTMLElement | null = null;
    game.moves.forEach((m, i) => {
      if (!row || m.color === 'w') {
        row = h('li', null, h('span', { class: 'no' }, `${m.moveNo}.`));
        if (m.color === 'b') row.append(h('span', { class: 'gap' }, '…'));
        rows.push(row);
      }
      const n = marked.get(i);
      row.append(
        h(
          'button',
          { type: 'button', class: n ? 'bad' : '', 'data-ply': i + 1, onclick: () => this.leaveLineAndGo(i + 1) },
          figurine(m.san),
          n ? h('b', { class: 'badge', 'aria-label': d.mistake.tab(n) }, n) : null,
        ),
      );
    });
    this.movesBox = h('ol', { class: 'moves' }, rows);
    return h(
      'section',
      { class: 'card' },
      h('h2', { class: 'card-title' }, d.moves.title),
      this.movesBox,
      h('p', { class: 'hint keys' }, d.board.keys),
    );
  }

  private markCurrentMove(): void {
    this.panel.querySelectorAll<HTMLElement>('[data-step]').forEach((b) => {
      b.toggleAttribute('data-current', Number(b.dataset.step) === this.line?.shown);
    });
    const box = this.movesBox;
    if (!box) return;
    box.querySelector('[data-current]')?.removeAttribute('data-current');
    const now = this.line ? null : box.querySelector<HTMLElement>(`[data-ply="${this.ply}"]`);
    if (!now) return;
    now.setAttribute('data-current', '');
    // Прокручиваем только сам список, а не страницу.
    const top = now.offsetTop - box.offsetTop;
    if (top < box.scrollTop || top + now.offsetHeight > box.scrollTop + box.clientHeight) {
      box.scrollTop = top - box.clientHeight / 2;
    }
  }
}
