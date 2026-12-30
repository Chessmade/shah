/** Вилка: одна фигура бьёт сразу две цели, и одну из них по линии движка действительно забирает. */
import { Chess } from 'chess.js';
import { other, type LineStep } from '../exchange';
import { attacks, canBeTaken, isRealTarget, pieces, type PieceAt } from './board';

export interface ForkFound {
  forker: PieceAt;
  targets: PieceAt[];
}

export function findFork(steps: LineStep[]): ForkFound | null {
  for (const k of [0, 2]) {
    const step = steps[k];
    if (!step) return null;
    const { move, after } = step;
    const chess = new Chess(after);
    const forker: PieceAt = { piece: move.promotion ?? move.piece, square: move.to };
    const targets = pieces(chess, other(move.color)).filter(
      (t) => attacks(chess, forker.square, t.square, move.color) && isRealTarget(chess, t, forker.piece),
    );
    if (targets.length < 2 || canBeTaken(after, forker.square)) continue;

    // Фигура с вилкой должна забрать одну из целей следующим ходом или через ход.
    const wins = [k + 2, k + 4].some((j) => {
      const s = steps[j];
      const stayed = !steps.slice(k + 1, j).some((x) => x.move.from === forker.square || x.move.to === forker.square);
      return (
        s && stayed && s.move.from === forker.square &&
        targets.some((t) => t.square === s.move.to && t.piece === s.move.captured)
      );
    });
    if (wins) return { forker, targets: targets.map(({ piece, square }) => ({ piece, square })) };
  }
  return null;
}
