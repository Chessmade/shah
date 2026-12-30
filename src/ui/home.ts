/** Первый экран: загрузка партии и пример объяснения. */
import { MAX_INPUT_LENGTH, ParseError, parseGame, type GameRecord } from '../core/game';
import { EXAMPLE_PGN } from '../example';
import { t } from '../i18n';
import { BoardView } from './board';
import { h } from './dom';

export interface HomeProps {
  /** Черновик переживает смену языка. */
  draft: string;
  onDraft: (text: string) => void;
  onOpen: (game: GameRecord) => void;
}

/** 17. Qd4: ошибка белых из той же партии, что открывает кнопка «Взять пример». */
const DEMO_MOVE = parseGame(EXAMPLE_PGN).moves[32];

export function home({ draft, onDraft, onOpen }: HomeProps): HTMLElement {
  const d = t();
  const status = h('p', { class: 'load-status', id: 'load-status', role: 'status' });
  const area = h('textarea', {
    id: 'pgn',
    rows: 6,
    spellcheck: 'false',
    autocapitalize: 'off',
    autocomplete: 'off',
    placeholder: d.load.placeholder,
    'aria-describedby': 'load-status load-hint',
  });
  area.value = draft;

  const say = (text: string, tone: 'ok' | 'error' | '') => {
    status.textContent = text;
    status.className = `load-status ${tone}`;
    area.toggleAttribute('aria-invalid', tone === 'error');
  };

  const open = (text: string) => {
    try {
      onOpen(parseGame(text));
    } catch (e) {
      if (!(e instanceof ParseError)) throw e;
      say(d.parseError(e), 'error');
      area.focus();
    }
  };

  // Пока человек пишет, показываем, сколько ходов понято. Ошибку до отправки не показываем.
  let timer = 0;
  const preview = () => {
    clearTimeout(timer);
    onDraft(area.value);
    timer = window.setTimeout(() => {
      try {
        const last = parseGame(area.value).moves.length;
        say(d.load.recognized(Math.ceil(last / 2)), 'ok');
      } catch {
        say('', '');
      }
    }, 300);
  };
  area.addEventListener('input', preview);
  if (draft) preview();

  const readFile = async (file: File | undefined) => {
    if (!file) return;
    if (file.size > MAX_INPUT_LENGTH * 2) return say(d.load.fileTooBig, 'error');
    try {
      area.value = await file.text();
    } catch {
      return say(d.load.fileUnreadable, 'error');
    }
    onDraft(area.value);
    open(area.value);
  };
  const picker = h('input', {
    type: 'file',
    accept: '.pgn,.txt,text/plain,application/x-chess-pgn',
    class: 'visually-hidden',
    id: 'file',
  });
  picker.addEventListener('change', () => {
    void readFile(picker.files?.[0]);
    picker.value = '';
  });

  const form = h(
    'form',
    {
      class: 'card load',
      onsubmit: (e: Event) => {
        e.preventDefault();
        open(area.value);
      },
    },
    h('label', { for: 'pgn', class: 'card-title' }, d.load.label),
    h('div', { class: 'drop' }, area, h('div', { class: 'drop-note', 'aria-hidden': 'true' }, d.load.dropHere)),
    status,
    h(
      'div',
      { class: 'load-actions' },
      h('button', { type: 'submit', class: 'btn primary' }, d.load.submit),
      picker,
      h('label', { for: 'file', class: 'btn' }, d.load.file),
      h(
        'button',
        {
          type: 'button',
          class: 'btn',
          onclick: () => {
            area.value = EXAMPLE_PGN;
            onDraft(area.value);
            open(area.value);
          },
        },
        d.load.example,
      ),
    ),
    h('p', { class: 'hint', id: 'load-hint' }, d.load.hint),
  );
  form.addEventListener('dragover', (e) => {
    e.preventDefault();
    form.classList.add('over');
  });
  form.addEventListener('dragleave', (e) => {
    if (!form.contains(e.relatedTarget as Node | null)) form.classList.remove('over');
  });
  form.addEventListener('drop', (e) => {
    e.preventDefault();
    form.classList.remove('over');
    void readFile(e.dataTransfer?.files[0]);
  });

  const demo = new BoardView();
  demo.set({
    fen: DEMO_MOVE.fenAfter,
    orientation: 'w',
    marks: ['d4'],
    arrows: [
      { from: 'e5', to: 'f3', tone: 'threat' },
      { from: 'g7', to: 'd4', tone: 'bad' },
    ],
    label: d.hero.demoText,
  });

  return h(
    'main',
    { class: 'home' },
    h('section', { class: 'intro' }, h('h1', null, d.hero.title), h('p', { class: 'lead' }, d.hero.lead), form),
    h(
      'section',
      { class: 'demo', 'aria-label': d.hero.demoTag },
      demo.el,
      h(
        'div',
        { class: 'demo-note' },
        h('p', { class: 'demo-tag' }, d.hero.demoTag),
        h('h2', null, d.hero.demoTitle),
        h('p', null, d.hero.demoText),
        h('p', { class: 'rule' }, d.hero.demoRule),
      ),
    ),
  );
}
