/**
 * Реплики фигур: на каждую позиция, где она звучит, и похожая, где она была бы неправдой.
 * Линии движка записаны здесь же, поэтому тесты быстрые, а объяснение строит настоящий код сайта.
 */
import { Chess } from 'chess.js';
import { describe, expect, it } from 'vitest';
import { buildMistake, type Mistake } from '../src/core/analyze';
import type { Score } from '../src/core/chances';
import { parseGame, toPlyMove } from '../src/core/game';
import { MAX_VOICES, pickVoices, voiceFor } from '../src/core/situation';
import { EXAMPLE_PGN } from '../src/example';
import kk from '../src/i18n/kk';
import ru from '../src/i18n/ru';
import { VOICES } from '../src/voices';

interface Setup {
  fen: string;
  /** Ошибочный ход. */
  move: string;
  /** Линия лучшего хода и линия расплаты, в записи e2e4. */
  best: string;
  punish: string;
  before?: Score;
  after?: Score;
  ply?: number;
}

function mistake({ fen, move, best, punish, before = { cp: 0 }, after, ply = 0 }: Setup): Mistake {
  const played = toPlyMove(new Chess(fen).move(move));
  const bad: Score = { cp: played.color === 'w' ? -400 : 400 };
  const line = (s: string) => (s ? s.split(' ') : []);
  return buildMistake(ply, played, { score: before, pv: line(best) }, { score: after ?? bad, pv: line(punish) });
}

const says = (s: Setup) => voiceFor(mistake(s));

const KNIGHT_EATEN: Setup = { fen: 'rnbqkbnr/ppp2ppp/3p4/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R w KQkq - 0 3', move: 'Ng5', best: 'd2d4 e5d4', punish: 'd8g5 d2d4 g5g6' };
const QUEEN_UNDER_PAWN: Setup = { fen: 'r1bqkbnr/pppp1ppp/2n5/4p3/4P3/5Q2/PPPP1PPP/RNB1KBNR w KQkq - 2 3', move: 'Qf4', best: 'f1b5 g8f6', punish: 'e5f4 d2d4' };
const QUEEN_FOR_PAWN: Setup = { fen: 'rnbqkbnr/ppp2ppp/4p3/3p4/8/1Q6/PPPP1PPP/RNB1KBNR w KQkq - 0 3', move: 'Qxd5', best: 'g1f3 g8f6', punish: 'e6d5 g1f3' };
const ROOK_FOR_KNIGHT: Setup = { fen: '3r2k1/pp3pp1/2n4p/8/8/7P/PP3PP1/2R3K1 w - - 0 1', move: 'Rxc6', best: 'g1f1 g8f8', punish: 'b7c6 g1f1' };
const FREE_KNIGHT: Setup = { fen: '6k1/pp3pp1/7p/3n4/8/7P/PP3PP1/3R2K1 w - - 0 1', move: 'a3', best: 'd1d5 g8f8', punish: 'd5f6 d1d8', before: { cp: 600 }, after: { cp: 100 } };
const MISSED_MATE: Setup = { fen: '6k1/5ppp/8/8/8/8/5PPP/3R2K1 w - - 0 1', move: 'Kf1', best: 'd1d8', punish: 'g8f8', before: { mate: 1 }, after: { cp: 500 } };
const FOOLS_MATE: Setup = { fen: 'rnbqkbnr/pppp1ppp/8/4p3/8/5P2/PPPPP1PP/RNBQKBNR w KQkq - 0 2', move: 'g4', best: 'e2e4 b8c6', punish: 'd8h4', after: { mate: -1 } };
const LOCKED_BY_PAWNS: Setup = { fen: '3r2k1/5ppp/8/8/8/8/5PPP/1R4K1 w - - 0 1', move: 'Rb7', best: 'g2g3 g8f8', punish: 'd8d1', after: { mate: -1 } };
const LOCKED_BY_ROOK: Setup = { ...LOCKED_BY_PAWNS, fen: '3r2k1/5ppp/8/8/8/8/5PRP/1R4K1 w - - 0 1', best: 'g2g3 g8f8' };
const FORK_ROOK_LOST: Setup = { fen: '6k1/pp3pp1/7p/8/1n6/8/PP2QPPP/R5K1 w - - 0 1', move: 'Qe3', best: 'a2a3 b4c6', punish: 'b4c2 e3d2 c2a1 d2d4' };
const PINNED_TO_KING: Setup = { fen: '4k3/pp3ppp/2np4/8/8/8/PP3PPP/4R1K1 b - - 0 1', move: 'Ne5', best: 'e8d7 e1d1', punish: 'f2f4 e8d7 f4e5 d6e5 e1e5' };
const STALEMATE: Setup = { fen: '7k/8/6K1/8/8/8/8/5Q2 w - - 0 1', move: 'Qf7', best: 'f1f8', punish: '', before: { mate: 1 }, after: { cp: 0 } };
const BISHOP_PINNED: Setup = { fen: '4k3/pp3ppp/8/3p4/8/3b4/PP3PPP/4R1K1 b - - 0 1', move: 'Be4', best: 'e8d7 e1d1', punish: 'f2f3 e8d7 f3e4 d5e4 e1e4' };
/** 4... Кxe4 из партии-примера: ферзь ставит шах и забирает коня. */
const knightForked = parseGame(EXAMPLE_PGN).moves[7];
const QUEEN_FORKS_KNIGHT: Setup = { fen: knightForked.fenBefore, move: knightForked.san, best: 'g7g6 d2d4', punish: 'd1a4 b8c6 a4e4' };
const knightOpens = parseGame(EXAMPLE_PGN).moves[32];
const KNIGHT_OPENS_BISHOP: Setup = { fen: knightOpens.fenBefore, move: knightOpens.san, best: 'c3b5 c6b5', punish: 'e5f3 g2f3 g7d4 d1d4', before: { cp: 270 }, after: { cp: -20 } };

interface Row {
  text: string;
  yes: Setup;
  who: [piece: string, color: string];
  no: Setup;
  whyNot: string;
  /** Похожая позиция должна быть именно такой ошибкой, иначе тест ничего не доказывает. */
  noKind: string;
}

const ROWS: Row[] = [
  {
    text: 'В Казахстане меня даже на доске съедают',
    yes: KNIGHT_EATEN, who: ['n', 'w'],
    no: { fen: 'rnbqkbnr/pppp1ppp/8/4p3/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2', move: 'Ba6', best: 'g1f3 b8c6', punish: 'b7a6 g1f3' },
    whyNot: 'съели слона, а не коня',
    noKind: 'undefended',
  },
  {
    text: 'Под пешку. Красавчик, чё сказать',
    yes: QUEEN_UNDER_PAWN, who: ['q', 'w'],
    no: { fen: 'rnbqkbnr/ppp1pppp/3p4/8/4P3/5Q2/PPPP1PPP/RNB1KBNR w KQkq - 0 3', move: 'Qf5', best: 'd2d4 g8f6', punish: 'c8f5 e4f5' },
    whyNot: 'ферзя забрал слон, а не пешка',
    noKind: 'attacked',
  },
  {
    text: 'Да, я не самый красивый. Но чтобы вот так...',
    yes: FREE_KNIGHT, who: ['n', 'b'],
    no: { fen: '6k1/pp3pp1/7p/3r4/8/1B5P/PP3PP1/6K1 w - - 0 1', move: 'a3', best: 'b3d5 g8f8', punish: 'd5d1 g1h2' },
    whyNot: 'без защиты стояла ладья',
    noKind: 'missedCapture',
  },
  {
    text: 'Слава богу, я против тебя играю',
    yes: MISSED_MATE, who: ['k', 'b'],
    no: { fen: '7k/8/5K2/8/8/8/8/6Q1 w - - 0 1', move: 'Qa1', best: 'g1g7', punish: 'h8g8', before: { mate: 1 }, after: { mate: 2 } },
    whyNot: 'мат всё равно будет, только позже',
    noKind: 'unclear',
  },
  {
    text: 'Ну ты атакуй, атакуй. Чё встал?',
    yes: FOOLS_MATE, who: ['k', 'w'],
    no: { ...FOOLS_MATE, before: { mate: -2 } },
    whyNot: 'мат был неизбежен и до этого хода',
    noKind: 'unclear',
  },
  {
    text: 'Ладья, я за помощью! Не жди меня',
    yes: FORK_ROOK_LOST, who: ['q', 'w'],
    no: { ...FORK_ROOK_LOST, punish: 'b4c2 a1c1 c2e3 f2e3' },
    whyNot: 'забрали самого ферзя, он никуда не ушёл',
    noKind: 'fork',
  },
  {
    text: 'Я бы свалил, но сзади начальство',
    yes: BISHOP_PINNED, who: ['b', 'b'],
    no: { fen: '4k3/pp3pp1/7p/4p3/6b1/5N2/PP3PP1/3QK3 w - - 0 1', move: 'a3', best: 'd1d3 g4f3', punish: 'e5e4 a3a4 e4f3 g2f3 g4h5' },
    whyNot: 'сзади ферзь, а не король',
    noKind: 'pin',
  },
  {
    text: 'Пацаны, я вас просил охранять, а не запирать',
    yes: LOCKED_BY_PAWNS, who: ['k', 'w'],
    no: LOCKED_BY_ROOK,
    whyNot: 'одно поле закрыла ладья, а не пешка',
    noKind: 'backRank',
  },
  {
    text: 'Ты меня на что поменял? На ЭТО?',
    yes: ROOK_FOR_KNIGHT, who: ['r', 'w'],
    no: { fen: 'r1bqkbnr/1ppp1ppp/p1n5/4p3/B3P3/5N2/PPPP1PPP/RNBQK2R w KQkq - 0 4', move: 'Bxc6', best: 'e1g1 g8f6', punish: 'd7c6 e1g1' },
    whyNot: 'слон за коня, размен равный',
    noKind: 'unclear',
  },
  {
    text: 'Я вообще ничего не делал. Спасибо',
    yes: STALEMATE, who: ['k', 'b'],
    no: { ...STALEMATE, before: { cp: 150 } },
    whyNot: 'игрок ещё не выигрывал',
    noKind: 'stalemate',
  },
  {
    text: 'Я за конём следил! Кто ж знал, что он не один',
    yes: KNIGHT_OPENS_BISHOP, who: ['q', 'w'],
    no: { fen: 'r1b1kbnr/pp3ppp/1q2p3/3pP3/3N4/3B4/PP3PPP/RNBQK2R b KQkq - 0 8', move: 'Qxd4', best: 'b6d8 e1g1', punish: 'd3b5 c8d7 d1d4' },
    whyNot: 'линию открыл слон, а не конь',
    noKind: 'discovered',
  },
];

describe.each(ROWS)('«$text»', ({ text, yes, who, no, whyNot, noKind }) => {
  it('звучит, и говорит нужная фигура', () => {
    expect(says(yes)).toEqual({ text, piece: who[0], color: who[1] });
  });
  it(`молчит: ${whyNot}`, () => {
    expect(mistake(no).explanation.kind).toBe(noKind);
    expect(says(no)?.text).not.toBe(text);
  });
});

describe('конь съеден: эта реплика важнее всех', () => {
  const EATEN = 'В Казахстане меня даже на доске съедают';

  it('партия-пример за чёрных, 4... Кxe4: коня забрали вилкой', () => {
    const m = mistake(QUEEN_FORKS_KNIGHT);
    expect(m.explanation).toMatchObject({ kind: 'fork', role: 'allowed', forker: { piece: 'q' } });
    expect(voiceFor(m)).toEqual({ text: EATEN, piece: 'n', color: 'b' });
  });

  const others: [string, Setup, string][] = [
    ['конь был защищён, но размен невыгоден', { fen: 'r1bqkb1r/pp3ppp/2np1n2/4p3/3NP3/2N1B3/PPP2PPP/R2QKB1R w KQkq - 0 7', move: 'a3', best: 'd4f3 f8e7', punish: 'e5d4 e3d4 c6d4 d1d4' }, 'attacked'],
    ['конь был связан с королём', PINNED_TO_KING, 'pin'],
    ['коня отдали за пешку', { fen: 'r1bqkbnr/pppp1ppp/2n5/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R w KQkq - 2 3', move: 'Nxe5', best: 'f1b5 a7a6', punish: 'c6e5 d2d4' }, 'badTrade'],
  ];
  it.each(others)('%s', (_name, setup, kind) => {
    const m = mistake(setup);
    expect(m.explanation.kind).toBe(kind);
    expect(voiceFor(m)?.text).toBe(EATEN);
  });
});

describe('правило после вилки', () => {
  it('говорит о той фигуре, которая напала', () => {
    const names = { best: '', reply: '' };
    const byQueen = ru.explain(mistake(QUEEN_FORKS_KNIGHT).explanation, names).rule;
    expect(byQueen).toContain('ферзь соперника');
    expect(byQueen).not.toMatch(/кон[ья]/);
    expect(ru.explain(mistake(FORK_ROOK_LOST).explanation, names).rule).toContain('конь соперника');
    expect(kk.explain(mistake(QUEEN_FORKS_KNIGHT).explanation, names).rule).toContain('уәзір');
  });
});

describe('правила показа', () => {
  it('проверены все реплики из файла', () => {
    expect(ROWS.map((r) => r.text).sort()).toEqual(VOICES.map((v) => v.text).sort());
  });

  it('точная реплика важнее общей', () => {
    // Мат по последней горизонтали за своими пешками: 8 важнее 5.
    expect(says(LOCKED_BY_PAWNS)?.text).toContain('Пацаны');
    expect(says(LOCKED_BY_ROOK)?.text).toContain('атакуй');
    // Ферзя отдали за пешку, и забрала его пешка: 2 важнее 9.
    expect(says(QUEEN_FOR_PAWN)?.text).toContain('Под пешку');
  });

  it('для «Позиция стала хуже» реплики нет', () => {
    const m = mistake({ ...KNIGHT_EATEN, move: 'h3', best: 'd2d4 e5d4', punish: 'g8f6 b1c3' });
    expect(m.explanation.kind).toBe('unclear');
    expect(voiceFor(m)).toBeNull();
  });

  it('не больше двух за партию, на самых больших ошибках', () => {
    const small = mistake({ ...ROOK_FOR_KNIGHT, ply: 0, after: { cp: -120 } });
    const big = mistake({ ...KNIGHT_EATEN, ply: 2, after: { cp: -500 } });
    const biggest = mistake({ ...FOOLS_MATE, ply: 4 });
    const picked = pickVoices([small, big, biggest]);
    expect(MAX_VOICES).toBe(2);
    expect([...picked.keys()].sort()).toEqual([2, 4]);
  });

  it('одна и та же реплика не звучит дважды за партию', () => {
    const picked = pickVoices([mistake({ ...KNIGHT_EATEN, ply: 0 }), mistake({ ...KNIGHT_EATEN, ply: 2 })]);
    expect(picked.size).toBe(1);
  });
});
