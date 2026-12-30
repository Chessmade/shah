/** Режим «Исправь ошибку»: позиция из своей партии, лучший ход ищет сам игрок. */
import { Chess, type Color } from 'chess.js';
import { finishedScore, judgeAttempt, type Mistake } from '../core/analyze';
import type { Score } from '../core/chances';
import { explain } from '../core/explain';
import { matchMove, type GameRecord } from '../core/game';
import type { Evaluator } from '../core/uci';
import { t } from '../i18n';
import type { Arrow, BoardState } from './board';
import { h } from './dom';
import { figurine, sanOf } from './format';

const NODES_ATTEMPT = 300_000;

type Phase = 'think' | 'checking' | 'right' | 'weaker' | 'wrong' | 'shown' | 'done';

export interface TrainerProps {
  game: GameRecord;
  color: Color;
  mistakes: Mistake[];
  startAt: number;
  engine: () => Evaluator;
  onBoard: (state: BoardState) => void;
  onExit: () => void;
}

export class Trainer {
  readonly el = h('section', { class: 'card trainer' });
  private index: number;
  private phase: Phase = 'think';
  private message = '';
  private hints = 0;
  private solved = new Set<number>();
  private seen = new Set<number>();
  private attempt: string | null = null;
  private replyUci: string | null = null;
  private abort: AbortController | null = null;

  constructor(private readonly props: TrainerProps) {
    this.index = props.startAt;
    this.render();
  }

  destroy(): void {
    this.abort?.abort();
  }

  /** Перерисовать, например после смены языка. */
  refresh(): void {
    if (this.phase !== 'think' && this.phase !== 'checking' && this.phase !== 'done') this.restart();
    else this.render();
  }

  private get mistake(): Mistake {
    return this.props.mistakes[this.index];
  }

  private restart(): void {
    this.abort?.abort();
    this.phase = 'think';
    this.message = '';
    this.attempt = null;
    this.replyUci = null;
    this.render();
  }

  private open(index: number): void {
    this.index = index;
    this.hints = 0;
    this.restart();
  }

  private next(): void {
    this.seen.add(this.index);
    const n = this.props.mistakes.length;
    for (let step = 1; step <= n; step++) {
      const i = (this.index + step) % n;
      if (!this.seen.has(i)) return this.open(i);
    }
    this.phase = 'done';
    this.render();
  }

  private async tryMove(uci: string): Promise<void> {
    const d = t().train;
    const m = this.mistake;
    const fen = m.move.fenBefore;
    this.attempt = uci;
    this.replyUci = null;
    const best = figurine(m.bestSan);

    if (uci === m.bestUci) return this.settle('right', d.best);
    if (uci === m.move.uci) {
      this.replyUci = m.punishLine[0] ?? null;
      return this.settle('wrong', d.samePlayed);
    }

    this.phase = 'checking';
    this.message = d.checking;
    this.render();

    const abort = new AbortController();
    this.abort = abort;
    const after = new Chess(fen);
    after.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] });
    let score: Score;
    let pv: string[] = [];
    try {
      const finished = finishedScore(after.fen());
      if (finished) {
        score = finished;
      } else {
        const moves = this.props.game.moves.slice(0, m.ply).map((x) => x.uci);
        const result = await this.props.engine().search({
          startFen: this.props.game.startFen,
          moves: [...moves, uci],
          nodes: NODES_ATTEMPT,
          signal: abort.signal,
        });
        score = result.score;
        pv = result.pv;
      }
    } catch {
      if (abort.signal.aborted) return;
      this.attempt = null;
      this.phase = 'think';
      this.message = d.failed;
      return this.render();
    }

    const verdict = judgeAttempt(m.scoreBefore, score, m.move.color);
    if (verdict === 'good' || verdict === 'best') return this.settle('right', d.good(best));
    if (verdict === 'weaker') return this.settle('weaker', d.weaker);

    this.replyUci = pv[0] ?? null;
    const reply = figurine(sanOf(after.fen(), pv[0]));
    const why = explain({
      fenBefore: fen,
      played: uci,
      scoreBefore: m.scoreBefore,
      scoreAfter: score,
      bestLine: m.bestLine,
      punishLine: pv,
    });
    // Причины вида «упущено» выдали бы ответ, поэтому их здесь не показываем.
    const spoils = why.kind === 'missedMate' || why.kind === 'missedCapture' || ('role' in why && why.role === 'missed');
    const reason = spoils || why.kind === 'unclear' ? '' : t().explain(why, { best, reply }).text;
    this.settle('wrong', [d.wrong, reason, !reason && reply ? d.replyIs(reply) : ''].filter(Boolean).join(' '));
  }

  private settle(phase: Phase, message: string): void {
    this.phase = phase;
    this.message = message;
    if (phase === 'right') this.solved.add(this.index);
    this.render();
  }

  private showAnswer(): void {
    this.attempt = this.mistake.bestUci;
    this.settle('shown', t().train.shown(figurine(this.mistake.bestSan)));
  }

  private boardState(): BoardState {
    const m = this.mistake;
    const chess = new Chess(m.move.fenBefore);
    let lastMove: BoardState['lastMove'] = null;
    const arrows: Arrow[] = [];
    if (this.attempt) {
      const uci = this.attempt;
      chess.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] });
      lastMove = { from: uci.slice(0, 2), to: uci.slice(2, 4) };
      if (this.phase === 'wrong' && this.replyUci) {
        arrows.push({ from: this.replyUci.slice(0, 2), to: this.replyUci.slice(2, 4), tone: 'threat' });
      }
      if (this.phase === 'right' || this.phase === 'shown') arrows.push({ ...lastMove, tone: 'good' });
    } else if (m.ply > 0) {
      const prev = this.props.game.moves[m.ply - 1];
      lastMove = { from: prev.from, to: prev.to };
    }
    const from = m.bestUci.slice(0, 2);
    const to = m.bestUci.slice(2, 4);
    return {
      fen: chess.fen(),
      orientation: this.props.color,
      lastMove,
      arrows,
      marks: this.phase === 'think' ? [from, to].slice(0, this.hints) : [],
      onMove: this.phase === 'think' ? (uci) => void this.tryMove(uci) : null,
      label: t().board.label(chess.turn()),
    };
  }

  private render(): void {
    const d = t().train;
    const { mistakes } = this.props;
    const m = this.mistake;
    const btn = (label: string, onclick: () => void, kind = '') =>
      h('button', { type: 'button', class: `btn ${kind}`, onclick }, label);
    const head = h(
      'div',
      { class: 'card-head' },
      h('h2', { class: 'card-title' }, d.title),
      h('button', { type: 'button', class: 'link', onclick: this.props.onExit }, d.exit),
    );

    if (this.phase === 'done') {
      this.el.replaceChildren(
        head,
        h('p', { class: 'verdict right' }, d.doneTitle),
        h('p', null, d.done(this.solved.size, mistakes.length)),
        h(
          'div',
          { class: 'actions' },
          btn(d.exit, this.props.onExit, 'primary'),
          btn(d.restart, () => {
            this.solved.clear();
            this.seen.clear();
            this.open(0);
          }),
        ),
      );
      return;
    }

    this.props.onBoard(this.boardState());

    const nextLabel = this.seen.size + 1 >= mistakes.length ? d.finish : d.next;
    const actions: HTMLElement[] = [];
    if (this.phase === 'think') {
      if (this.hints < 2) {
        actions.push(
          btn(d.hint, () => {
            this.hints++;
            const piece = new Chess(m.move.fenBefore).get(m.bestUci.slice(0, 2) as never)!;
            const from = { piece: piece.type, square: m.bestUci.slice(0, 2) };
            this.message = this.hints === 1 ? d.hintPiece(from) : d.hintSquare(from, m.bestUci.slice(2, 4));
            this.render();
          }),
        );
      }
      actions.push(btn(d.answer, () => this.showAnswer(), 'quiet'));
    } else if (this.phase === 'wrong' || this.phase === 'weaker') {
      actions.push(btn(d.again, () => this.restart(), 'primary'), btn(d.answer, () => this.showAnswer(), 'quiet'));
    } else if (this.phase === 'right' || this.phase === 'shown') {
      actions.push(btn(nextLabel, () => this.next(), 'primary'));
    }

    const typed = h('input', {
      type: 'text',
      id: 'typed',
      placeholder: 'Nf3',
      autocomplete: 'off',
      autocapitalize: 'off',
      spellcheck: 'false',
    });
    const typeForm = h(
      'form',
      {
        class: 'typed',
        onsubmit: (e: Event) => {
          e.preventDefault();
          const found = matchMove(new Chess(m.move.fenBefore), typed.value.trim());
          if ('ok' in found) {
            void this.tryMove(found.ok.from + found.ok.to + (found.ok.promotion ?? ''));
          } else {
            typed.setAttribute('aria-invalid', 'true');
            this.message = d.noSuchMove;
            verdict.textContent = d.noSuchMove;
            typed.select();
          }
        },
      },
      h('label', { for: 'typed' }, d.typeMove),
      typed,
      h('button', { type: 'submit', class: 'btn' }, d.check),
    );

    const verdict = h('p', { class: 'verdict', role: 'status' }, this.message);
    const tone = { right: 'right', wrong: 'wrong', weaker: 'near', shown: 'near', think: '', checking: '', done: '' }[this.phase];
    if (tone) verdict.classList.add(tone);
    this.el.replaceChildren(
      head,
      h(
        'p',
        { class: 'task' },
        h('span', { class: 'count' }, d.progress(this.index + 1, mistakes.length)),
        ' ',
        d.task(m.move.color),
      ),
      verdict,
      h('div', { class: 'actions' }, actions),
      ...(this.phase === 'think' ? [typeForm] : []),
    );
  }
}
