/** Перевод оценки движка в понятные человеку шансы на победу. */
import type { Color } from 'chess.js';

/** Оценка с точки зрения белых: в сотых пешки или мат в N ходов (минус: мат ставят чёрные). */
export type Score = { cp: number; mate?: undefined } | { mate: number; cp?: undefined };

/**
 * Шансы белых от 0 до 100. Логистическая кривая подобрана по партиям людей:
 * одна и та же потеря пешки важнее в равной позиции, чем в уже выигранной.
 */
export function whiteChances(score: Score): number {
  if (score.mate !== undefined) return score.mate > 0 ? 100 : 0;
  const cp = Math.max(-1500, Math.min(1500, score.cp));
  return 100 / (1 + Math.exp(-0.00368208 * cp));
}

export function chancesFor(score: Score, color: Color): number {
  const w = whiteChances(score);
  return color === 'w' ? w : 100 - w;
}

/** Сколько ходов до мата, который ставит эта сторона, или null. */
export function matesIn(score: Score, color: Color): number | null {
  if (score.mate === undefined) return null;
  const n = color === 'w' ? score.mate : -score.mate;
  return n > 0 ? n : null;
}
