/** Русские тексты сайта. */
import type { Color, PieceSymbol } from 'chess.js';
import { VALUE } from '../core/exchange';
import type { Explanation } from '../core/explain';
import type { ParseError } from '../core/game';
import type { PieceAt } from '../core/motifs/board';

/** Именительный, винительный, родительный, творительный, «его/её», «он/она». */
const NAMES: Record<PieceSymbol, [string, string, string, string, string, string]> = {
  p: ['пешка', 'пешку', 'пешки', 'пешкой', 'её', 'она'],
  n: ['конь', 'коня', 'коня', 'конём', 'его', 'он'],
  b: ['слон', 'слона', 'слона', 'слоном', 'его', 'он'],
  r: ['ладья', 'ладью', 'ладьи', 'ладьёй', 'её', 'она'],
  q: ['ферзь', 'ферзя', 'ферзя', 'ферзём', 'его', 'он'],
  k: ['король', 'короля', 'короля', 'королём', 'его', 'он'],
};
const nom = (p: PieceAt) => `${NAMES[p.piece][0]} на ${p.square}`;
const acc = (p: PieceAt) => `${NAMES[p.piece][1]} на ${p.square}`;
const cap = (s: string) => s[0].toUpperCase() + s.slice(1);

function plural(n: number, one: string, few: string, many: string): string {
  const d = n % 10;
  const h = n % 100;
  if (d === 1 && h !== 11) return one;
  if (d >= 2 && d <= 4 && (h < 12 || h > 14)) return few;
  return many;
}
const inMoves = (n: number) => (n === 1 ? 'в один ход' : `в ${n} ${plural(n, 'ход', 'хода', 'ходов')}`);
const points = (n: number) => `${n} ${plural(n, 'очко', 'очка', 'очков')}`;
const sideGen = (c: Color) => (c === 'w' ? 'белых' : 'чёрных');
const joinAnd = (list: string[]) =>
  list.length < 2 ? list.join('') : `${list.slice(0, -1).join(', ')} и ${list[list.length - 1]}`;

export interface ExplainedText {
  title: string;
  text: string;
  rule: string;
}

export interface ExplainNames {
  /** Лучший ход в записи со значками фигур. */
  best: string;
  /** Ответ соперника по линии движка. */
  reply: string;
}

const ru = {
  code: 'ru',
  languageName: 'Русский',
  needsReview: '',
  pageTitle: 'Шах: пойми свои ошибки в шахматах',
  tagline: 'Разбор партий для начинающих',

  hero: {
    title: 'Узнай, где ты ошибся в партии',
    lead: 'Вставь запись партии. «Шах» найдёт до трёх главных ошибок и объяснит их простыми словами.',
    demoTag: 'Пример разбора',
    demoTitle: 'Ферзь встал под скрытый удар',
    demoText: 'Белые пошли ферзём на d4. Конь соперника уходит на f3 с шахом и открывает слона на g7, а тот забирает ферзя.',
    demoRule: 'Если твой ферзь стоит на одной линии с фигурой соперника, следи, что откроется.',
  },

  load: {
    title: 'Твоя партия',
    label: 'Запись партии или ходы',
    placeholder: '1. e4 e5 2. Nf3 Nc6 3. Bc4 …',
    hint: 'Подойдёт PGN с Chess.com или Lichess, а ещё можно написать ходы самому: латиницей (Nf3) или по-русски (Кf3).',
    file: 'Выбрать файл',
    example: 'Взять пример',
    submit: 'Открыть партию',
    recognized: (moves: number) => `Распознано: ${moves} ${plural(moves, 'ход', 'хода', 'ходов')}`,
    dropHere: 'Отпусти файл здесь',
    firstOfMany: 'В записи несколько партий. Открыта первая.',
    another: 'Другая партия',
    fileTooBig: 'Файл слишком большой. Нужен файл PGN с одной партией.',
    fileUnreadable: 'Не получилось прочитать файл. Попробуй другой или вставь запись текстом.',
  },

  parseError(e: ParseError): string {
    const { token = '', moveNo, color, options = [] } = e.details;
    const where = moveNo && color ? `ход ${moveNo} ${sideGen(color)}` : '';
    switch (e.code) {
      case 'empty':
        return 'Здесь пока пусто. Вставь запись партии или напиши ходы, например: 1. e4 e5 2. Nf3';
      case 'tooLong':
        return 'Запись слишком длинная. Вставь одну партию.';
      case 'noMoves':
        return 'В записи нет ходов. Проверь, что скопирована вся партия, а не только заголовок.';
      case 'badStartPosition':
        return 'Начальная позиция (строка FEN) записана с ошибкой.';
      case 'unclosedComment':
        return 'В записи открыта скобка { или (, но она не закрыта. Возможно, партия скопирована не до конца.';
      case 'notAMove':
        return `«${token}» не похоже на ход (${where}). Ход выглядит так: e4, Nf3, O-O.`;
      case 'illegalMove':
        return `Так пойти нельзя: ${where}, «${token}». Проверь этот ход и тот, что перед ним.`;
      case 'ambiguousMove':
        return `Непонятно, какая фигура идёт: ${where}, «${token}». Напиши точнее: ${options.join(' или ')}.`;
      case 'gameAlreadyOver':
        return `Партия уже закончилась, а в записи есть ещё ${where}: «${token}».`;
    }
  },

  board: {
    label: (turn: Color) => `Шахматная доска. Ход ${sideGen(turn)}.`,
    first: 'В начало',
    prev: 'Ход назад',
    next: 'Ход вперёд',
    last: 'В конец',
    flip: 'Перевернуть доску',
    keys: 'Ходы можно листать стрелками ← и → на клавиатуре.',
    start: 'Начальная позиция',
    move: (no: number, color: Color, san: string) => `${no}${color === 'w' ? '.' : '…'} ${san}`,
    chances: 'Шансы на победу',
    white: 'Белые',
    black: 'Чёрные',
    chancesUnknown: 'Шансы появятся после разбора',
  },

  analysis: {
    whoAreYou: 'За кого разбираем?',
    white: 'За белых',
    black: 'За чёрных',
    start: 'Найти ошибки',
    loadingEngine: 'Загружаем движок…',
    positions: (done: number, total: number) => `Проверяем позиции: ${done} из ${total}`,
    refining: 'Перепроверяем главные ошибки',
    cancel: 'Остановить',
    cancelled: 'Разбор остановлен. Его можно запустить снова.',
    failed: 'Движок не запустился. Проверь интернет и попробуй ещё раз.',
    retry: 'Попробовать ещё раз',
    note: 'Партию считает Stockfish прямо на твоём устройстве. Запись никуда не отправляется.',
    none: 'Крупных ошибок не нашли. Отличная партия!',
    noneText: 'Ни один ход этой стороны не ухудшил шансы заметно. Можно посмотреть партию за другую сторону.',
  },

  mistake: {
    heading: (n: number): string => (n === 1 ? 'Главная ошибка' : 'Главные ошибки'),
    tab: (i: number) => `Ошибка ${i}`,
    move: (no: number) => `Ход ${no}`,
    played: 'Сыграно',
    best: 'Лучше',
    chances: 'Шансы на победу',
    whatNext: 'Что будет дальше',
    howBetter: 'Как надо было',
    rule: 'Правило',
    train: 'Исправить самому',
    trainAll: 'Исправить ошибки самому',
    show: 'Показать на доске',
  },

  line: {
    punish: 'Что будет дальше',
    better: 'Как надо было',
    back: 'Вернуться к партии',
    hint: 'Листай вариант кнопками под доской.',
  },

  chart: {
    title: 'График партии',
    label: 'Шансы выбранной стороны после каждого хода',
    sub: (c: Color) => `Шансы ${sideGen(c)} на победу. Нажми на график, чтобы открыть ход.`,
    mistake: (i: number) => `ошибка ${i}`,
  },

  moves: { title: 'Ходы' },

  train: {
    title: 'Исправь ошибку',
    task: (c: Color) => `Ход ${sideGen(c)}. Найди ход лучше, чем в партии.`,
    progress: (i: number, n: number) => `${i} из ${n}`,
    typeMove: 'Или напиши ход',
    check: 'Проверить',
    noSuchMove: 'Такого хода здесь нет. Напиши, например: Nf3 или e4.',
    checking: 'Проверяем ход…',
    hint: 'Подсказка',
    hintPiece: (p: PieceAt) => `Присмотрись: здесь поможет ${nom(p)}.`,
    hintSquare: (p: PieceAt, to: string) => `Попробуй пойти так: ${nom(p)} идёт на ${to}.`,
    answer: 'Показать ответ',
    again: 'Ещё раз',
    next: 'Следующая',
    finish: 'Закончить',
    exit: 'К разбору',
    best: 'Верно! Это лучший ход.',
    good: (best: string) => `Верно! Этот ход почти так же силён, как ${best}.`,
    weaker: 'Хороший ход, позиция выиграна. Но здесь есть мат. Попробуешь найти?',
    wrong: 'Пока не то.',
    samePlayed: 'Этот ход и был ошибкой в партии. Поищи другой.',
    replyIs: (reply: string) => `Соперник ответит ${reply}.`,
    shown: (best: string) => `Лучший ход: ${best}.`,
    doneTitle: 'Готово!',
    done: (ok: number, n: number) =>
      ok === n ? `Все ошибки исправлены: ${ok} из ${n}.` : `Исправлено без ответа: ${ok} из ${n}. Остальные можно пройти ещё раз.`,
    restart: 'Пройти ещё раз',
    failed: 'Не удалось проверить ход. Попробуй ещё раз.',
  },

  theme: { toDark: 'Включить тёмную тему', toLight: 'Включить светлую тему' },
  language: 'Язык сайта',

  footer: {
    engine: 'Анализ:',
    license: 'Лицензия GPL-3.0',
    source: 'Исходный код движка',
    siteSource: 'Исходный код сайта',
    notices: 'Лицензии',
    voices: 'Реплики фигур',
  },

  explain(e: Explanation, { best, reply }: ExplainNames): ExplainedText {
    switch (e.kind) {
      case 'missedMate':
        return {
          title: 'Пропущенный мат',
          text:
            e.mateIn === 1
              ? `Здесь был мат в один ход: ${best}.`
              : `Здесь был мат ${inMoves(e.mateIn)}. Он начинается с хода ${best}.`,
          rule: 'Сначала посмотри на все свои шахи. Один из них может оказаться матом.',
        };
      case 'allowedMate':
        return {
          title: 'Подставленный мат',
          text:
            e.mateIn === 1
              ? `После этого хода соперник сразу ставит мат: ${reply}.`
              : `После этого хода соперник ставит мат ${inMoves(e.mateIn)}, и защиты уже нет. Он начинает с хода ${reply}.`,
          rule: 'Перед своим ходом спроси себя: какие шахи есть у соперника?',
        };
      case 'backRank':
        return {
          title: 'Слабая последняя горизонталь',
          text: e.lost
            ? `Соперник забирает ${acc(e.lost)}, а отбить нельзя. Король заперт за своими же фигурами, и после ответного взятия будет мат на последней горизонтали.`
            : `Король заперт за своими же фигурами. Соперник ставит мат на последней горизонтали ${inMoves(e.mateIn ?? 1)}, начиная с ${reply}.`,
          rule: 'Сделай королю «форточку»: продвинь крайнюю пешку на одно поле.',
        };
      case 'stalemate':
        return {
          title: 'Пат вместо победы',
          text: 'Сопернику некуда ходить, но шаха нет. Это пат, и партия закончилась вничью.',
          rule: 'Когда у соперника мало фигур, проверь: останется ли у него хоть один ход?',
        };
      case 'undefended': {
        const [, a, , , it] = NAMES[e.target.piece];
        const by = NAMES[e.attacker.piece];
        const reason = {
          movedThere: `На поле ${e.target.square} ${a} никто не защищает.`,
          leftDefense: `Этот ход убрал защиту: ${nom(e.target)} теперь без охраны.`,
          openedLine: `Этот ход открыл дорогу для ${by[2]} соперника, а ${nom(e.target)} без защиты.`,
          ignored: `${cap(nom(e.target))} уже под боем, а этот ход угрозу не убрал.`,
          other: `${cap(nom(e.target))} без защиты.`,
        }[e.cause];
        return {
          title: 'Фигура без защиты',
          text: `${reason} Соперник забирает ${it} ${by[3]} бесплатно.`,
          rule: 'Перед ходом проверь: все ли мои фигуры защищены?',
        };
      }
      case 'attacked': {
        const target = NAMES[e.target.piece];
        const by = NAMES[e.attacker.piece];
        const reason = {
          movedThere: `На поле ${e.target.square} ${target[1]} бьёт ${by[0]} соперника.`,
          leftDefense: `Этот ход ослабил защиту: ${nom(e.target)} под боем.`,
          openedLine: `Этот ход открыл дорогу для ${by[2]} соперника, и ${nom(e.target)} под боем.`,
          ignored: `${cap(nom(e.target))} уже под боем, а этот ход угрозу не убрал.`,
          other: `${cap(nom(e.target))} под боем.`,
        }[e.cause];
        return {
          title: 'Фигура под боем',
          text: e.cheaper
            ? `${reason} Отбить можно, но это не спасает: ${by[0]} стоит дешевле, чем ${target[0]}.`
            : `${reason} Защиты не хватает: соперник бьёт на это поле большим числом фигур.`,
          rule: 'Посмотри, на что нападает последний ход соперника. Дорогую фигуру уводи от дешёвой.',
        };
      }
      case 'badTrade':
        return {
          title: 'Невыгодный размен',
          text:
            e.gotValue === VALUE[e.got.piece]
              ? `В этом размене ты отдаёшь ${NAMES[e.gave.piece][1]}, а получаешь только ${NAMES[e.got.piece][1]}.`
              : e.gotValue > 0
                ? `Ты отдаёшь ${NAMES[e.gave.piece][1]} (${points(VALUE[e.gave.piece])}), а взамен получаешь всего ${points(e.gotValue)}.`
                : `Ты отдаёшь ${NAMES[e.gave.piece][1]} за ${NAMES[e.got.piece][1]}, и дальше соперник забирает ещё.`,
          rule: 'Перед разменом сравни цену: пешка 1, конь и слон по 3, ладья 5, ферзь 9.',
        };
      case 'fork': {
        const both = joinAnd(e.targets.map(acc));
        return {
          title: e.role === 'allowed' ? 'Вилка соперника' : 'Упущенная вилка',
          text:
            e.role === 'allowed'
              ? `Соперник ставит вилку: ${nom(e.forker)} нападает сразу на ${both}. Всё спасти не получится.`
              : `Здесь была вилка. ${cap(nom(e.forker))} нападает сразу на ${both}, и соперник не успевает всё спасти.`,
          rule:
            e.role === 'allowed'
              ? `Перед ходом проверь, с какого поля ${NAMES[e.forker.piece][0]} соперника нападёт сразу на две твои фигуры.`
              : 'Ищи ход, который нападает сразу на две фигуры.',
        };
      }
      case 'pin': {
        const p = NAMES[e.pinned.piece];
        const stuck =
          e.behind.piece === 'k'
            ? `${cap(nom(e.pinned))} не может уйти: за ${p[5] === 'она' ? 'ней' : 'ним'} король, а линию держит ${nom(e.pinner)}.`
            : `${cap(nom(e.pinned))} в связке: если ${p[5]} уйдёт, ${nom(e.pinner)} заберёт ${acc(e.behind)}.`;
        const mine = e.role === 'allowed';
        const result = e.guarded
          ? `Поэтому отбить нечем, и ${acc(e.guarded)} ${mine ? 'соперник забирает бесплатно' : 'можно было забрать бесплатно'}.`
          : mine
            ? `Соперник нападает и забирает ${p[4]}.`
            : `Можно было напасть и забрать ${p[4]}.`;
        return {
          title: mine ? 'Связка' : 'Упущенная связка',
          text: `${stuck} ${result}`,
          rule: mine
            ? 'Не держи короля и ферзя на одной линии со своей фигурой, если туда смотрит слон или ладья соперника.'
            : 'Связанная фигура не может уйти. Нападай на неё ещё раз.',
        };
      }
      case 'discovered': {
        const mine = e.role === 'allowed';
        const mover = NAMES[e.mover.piece][0];
        return {
          title: mine ? 'Вскрытое нападение' : 'Упущенное вскрытое нападение',
          text: mine
            ? `${cap(mover)} соперника уходит на ${e.mover.square} и открывает ${acc(e.slider)}. Теперь под ударом ${nom(e.target)}, и соперник выигрывает материал.`
            : `Здесь ${mover} уходит на ${e.mover.square} и открывает ${acc(e.slider)}. Под ударом оказывается ${nom(e.target)}, и ты выигрываешь материал.`,
          rule: mine
            ? 'Если твой ферзь или король стоит на одной линии с фигурой соперника, следи, что откроется.'
            : 'Посмотри, какие твои фигуры закрывают линию слону, ладье или ферзю.',
        };
      }
      case 'missedCapture': {
        const t = NAMES[e.target.piece];
        const by = NAMES[e.by.piece][3];
        return {
          title: 'Упущенное взятие',
          text: e.free
            ? `Здесь можно было бесплатно забрать ${acc(e.target)} ${by}. Отбить соперник не мог.`
            : `Здесь можно было забрать ${acc(e.target)} ${by}. Даже если соперник отобьёт, ${
                e.cheaper ? `${t[0]} стоит дороже` : 'размен тебе выгоден'
              }.`,
          rule: 'Перед каждым ходом посмотри: что сейчас можно забрать?',
        };
      }
      case 'unclear':
        return {
          title: 'Позиция стала хуже',
          text:
            (e.materialLost > 0
              ? `В варианте движка ты теряешь материал, примерно ${e.materialLost} ${plural(e.materialLost, 'пешку', 'пешки', 'пешек')} по цене. `
              : '') +
            'Одной простой причины мы не нашли и придумывать не будем. Сравни на доске два варианта.',
          rule: 'Сравни ход партии и лучший ход: что изменилось после ответа соперника?',
        };
    }
  },
};

export type Dict = typeof ru;
export default ru;
