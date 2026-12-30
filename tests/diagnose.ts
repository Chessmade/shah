/** Прогоняет одну ошибку через настоящий движок и тот же код, что работает на сайте. */
import { Chess } from 'chess.js';
import { afterAll, describe, expect, it } from 'vitest';
import { finishedScore, NODES_DEEP, type PositionEval } from '../src/core/analyze';
import { explain, type Explanation } from '../src/core/explain';
import type { UciEngine } from '../src/core/uci';
import { nodeEngine } from './node-engine';

let engine: UciEngine | null = null;
/** По умолчанию та же глубина, что на сайте. NODES=60000 проверяет, насколько выводы от неё зависят. */
const NODES = Number(process.env.NODES ?? NODES_DEEP);

async function evaluate(fen: string): Promise<PositionEval> {
  const finished = finishedScore(fen);
  if (finished) return { score: finished, pv: [] };
  engine ??= nodeEngine();
  await engine.newGame();
  return engine.search({ startFen: fen, moves: [], nodes: NODES });
}

export async function diagnose(fen: string, san: string): Promise<Explanation> {
  const move = new Chess(fen).move(san);
  const before = await evaluate(move.before);
  const after = await evaluate(move.after);
  return explain({
    fenBefore: move.before,
    played: move.from + move.to + (move.promotion ?? ''),
    scoreBefore: before.score,
    scoreAfter: after.score,
    bestLine: before.pv,
    punishLine: after.pv,
  });
}

export interface Case {
  name: string;
  fen: string;
  move: string;
  /** Ожидаемая причина целиком или частью. */
  is?: Record<string, unknown>;
  /** Причина, которой здесь быть не должно. */
  not?: string;
}

export function cases(title: string, list: Case[]): void {
  describe(title, () => {
    it.each(list)('$name', async ({ fen, move, is, not }) => {
      const result = await diagnose(fen, move);
      if (is) expect(result).toMatchObject(is);
      if (not) expect(result.kind, JSON.stringify(result)).not.toBe(not);
    });
  });
}

export function closeEngineAfterAll(): void {
  afterAll(() => engine?.close());
}
