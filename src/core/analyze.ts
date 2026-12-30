/** Оценка всей партии и выбор главных ошибок. */
import { Chess, type Color } from 'chess.js';
import { chancesFor, matesIn, type Score } from './chances';
import { explain, type Explanation } from './explain';
import type { GameRecord, PlyMove } from './game';
import type { EngineResult, Evaluator } from './uci';

export interface PositionEval {
  score: Score;
  pv: string[];
}

export interface Mistake {
  /** Номер полухода в партии, с нуля. */
  ply: number;
  move: PlyMove;
  bestUci: string;
  bestSan: string;
  chancesBefore: number;
  chancesAfter: number;
  /** Что будет дальше: линия после сыгранного хода. */
  punishLine: string[];
  /** Как надо было: линия из позиции до ошибки. */
  bestLine: string[];
  explanation: Explanation;
  /** Оценка позиции до ошибки: с ней сравнивают ответ в тренировке. */
  scoreBefore: Score;
}

export interface Analysis {
  /** Оценка каждой позиции: до первого хода, после первого и так далее. */
  evals: PositionEval[];
}

export const NODES_PASS = 60_000;
export const NODES_DEEP = 300_000;
/** Потеря шансов, начиная с которой ход считается ошибкой. */
export const MIN_LOSS = 10;
/** Пропущенный короткий мат важен, даже если позиция осталась выигранной. */
const SHORT_MATE = 3;

/** Оценка законченной позиции: движок для неё не нужен. */
export function finishedScore(fen: string): Score | null {
  const chess = new Chess(fen);
  if (chess.isCheckmate()) return { mate: chess.turn() === 'w' ? -1 : 1 };
  if (chess.isStalemate() || chess.isInsufficientMaterial()) return { cp: 0 };
  return null;
}

async function evaluateAt(
  engine: Evaluator,
  game: GameRecord,
  ply: number,
  nodes: number,
  signal?: AbortSignal,
): Promise<PositionEval> {
  const fen = ply === 0 ? game.startFen : game.moves[ply - 1].fenAfter;
  const finished = finishedScore(fen);
  if (finished) return { score: finished, pv: [] };
  const moves = game.moves.slice(0, ply).map((m) => m.uci);
  const { score, pv }: EngineResult = await engine.search({ startFen: game.startFen, moves, nodes, signal });
  return { score, pv };
}

export async function analyzeGame(
  engine: Evaluator,
  game: GameRecord,
  options: { nodes?: number; signal?: AbortSignal; onProgress?: (done: number, total: number) => void } = {},
): Promise<Analysis> {
  const total = game.moves.length + 1;
  const evals: PositionEval[] = [];
  options.onProgress?.(0, total);
  for (let ply = 0; ply < total; ply++) {
    evals.push(await evaluateAt(engine, game, ply, options.nodes ?? NODES_PASS, options.signal));
    options.onProgress?.(ply + 1, total);
  }
  return { evals };
}

/** Насколько ход испортил позицию: потеря шансов, а для пропущенного короткого мата не меньше порога. */
export function severity(before: Score, after: Score, color: Color): number {
  const loss = chancesFor(before, color) - chancesFor(after, color);
  const had = matesIn(before, color);
  if (had !== null && had <= SHORT_MATE && matesIn(after, color) === null) return Math.max(loss, MIN_LOSS);
  return loss;
}

/**
 * До трёх главных ошибок стороны. Кандидатов из быстрого прохода движок
 * проверяет глубже, и часть из них при этом отсеивается.
 */
export async function findMistakes(
  engine: Evaluator,
  game: GameRecord,
  analysis: Analysis,
  color: Color,
  options: { limit?: number; nodes?: number; signal?: AbortSignal; onProgress?: (done: number, total: number) => void } = {},
): Promise<Mistake[]> {
  const limit = options.limit ?? 3;
  const nodes = options.nodes ?? NODES_DEEP;
  const candidates = game.moves
    .map((move, ply) => ({
      move,
      ply,
      loss: severity(analysis.evals[ply].score, analysis.evals[ply + 1].score, color),
    }))
    .filter((c) => c.move.color === color && c.loss >= MIN_LOSS * 0.8)
    .sort((a, b) => b.loss - a.loss)
    .slice(0, limit + 2);

  const checked: { loss: number; mistake: Mistake }[] = [];
  for (let i = 0; i < candidates.length; i++) {
    options.onProgress?.(i, candidates.length);
    const { ply, move } = candidates[i];
    const before = await evaluateAt(engine, game, ply, nodes, options.signal);
    const after = await evaluateAt(engine, game, ply + 1, nodes, options.signal);
    const loss = severity(before.score, after.score, color);
    if (loss < MIN_LOSS || !before.pv[0] || before.pv[0] === move.uci) continue;
    checked.push({ loss, mistake: buildMistake(ply, move, before, after) });
  }
  options.onProgress?.(candidates.length, candidates.length);
  return checked
    .sort((a, b) => b.loss - a.loss)
    .slice(0, limit)
    .map((c) => c.mistake)
    .sort((a, b) => a.ply - b.ply);
}

/**
 * Полный разбор одной стороны: оценка партии и её главные ошибки.
 *
 * Движок помнит прошлые позиции, и от этой памяти зависят его линии. Поэтому каждая сторона
 * начинает с чистой памяти и заново проходит всю партию. Так объяснение не меняется от того,
 * кого разобрали первым. Просто стереть память перед проверкой ошибок нельзя: быстрый проход
 * помогает движку найти точную линию, без него чаще выходит «Позиция стала хуже».
 */
export async function analyzeSide(
  engine: Evaluator,
  game: GameRecord,
  color: Color,
  options: {
    signal?: AbortSignal;
    onPositions?: (done: number, total: number) => void;
    onMistakes?: (done: number, total: number) => void;
  } = {},
): Promise<{ analysis: Analysis; mistakes: Mistake[] }> {
  const { signal } = options;
  await engine.newGame();
  const analysis = await analyzeGame(engine, game, { signal, onProgress: options.onPositions });
  const mistakes = await findMistakes(engine, game, analysis, color, { signal, onProgress: options.onMistakes });
  return { analysis, mistakes };
}

export function buildMistake(ply: number, move: PlyMove, before: PositionEval, after: PositionEval): Mistake {
  const bestUci = before.pv[0];
  const best = new Chess(move.fenBefore).move({
    from: bestUci.slice(0, 2),
    to: bestUci.slice(2, 4),
    promotion: bestUci[4],
  });
  return {
    ply,
    move,
    bestUci,
    bestSan: best.san,
    chancesBefore: Math.round(chancesFor(before.score, move.color)),
    chancesAfter: Math.round(chancesFor(after.score, move.color)),
    punishLine: after.pv,
    bestLine: before.pv,
    scoreBefore: before.score,
    explanation: explain({
      fenBefore: move.fenBefore,
      played: move.uci,
      scoreBefore: before.score,
      scoreAfter: after.score,
      bestLine: before.pv,
      punishLine: after.pv,
    }),
  };
}

export type Verdict = 'best' | 'good' | 'weaker' | 'wrong';

/** Проверка ответа в тренировке. Почти равные по силе ходы тоже засчитываются. */
export function judgeAttempt(best: Score, attempt: Score, color: Color): Verdict {
  const loss = chancesFor(best, color) - chancesFor(attempt, color);
  const had = matesIn(best, color);
  if (had !== null && matesIn(attempt, color) === null) return loss <= 5 ? 'weaker' : 'wrong';
  return loss <= 5 ? 'good' : 'wrong';
}
