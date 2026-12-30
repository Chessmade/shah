/** Вскрытое нападение: одна фигура отходит и открывает удар другой, стоявшей за ней. */
import { Chess } from 'chess.js';
import { other, VALUE, type LineStep } from '../exchange';
import { attacks, isBetween, isRealTarget, isSlider, pieces, type PieceAt } from './board';

export interface DiscoveredFound {
  mover: PieceAt;
  slider: PieceAt;
  target: PieceAt;
}

export function findDiscovered(steps: LineStep[]): DiscoveredFound | null {
  for (const k of [0, 2]) {
    const step = steps[k];
    if (!step) return null;
    const { move, before, after } = step;
    if (move.isKingsideCastle() || move.isQueensideCastle()) continue;
    const was = new Chess(before);
    const now = new Chess(after);

    for (const slider of pieces(now, move.color)) {
      if (!isSlider(slider.piece) || slider.square === move.to) continue;
      for (const target of pieces(now, other(move.color))) {
        if (!isBetween(slider.square, move.from, target.square)) continue;
        if (!attacks(now, slider.square, target.square, move.color)) continue;
        if (attacks(was, slider.square, target.square, move.color)) continue;
        if (!isRealTarget(now, target, slider.piece)) continue;

        // Подтверждение линией: открывшаяся фигура забирает цель
        // или отошедшая фигура забирает что-то ценное, пока соперник спасает цель.
        const confirmed = [k + 2, k + 4].some((j) => {
          const s = steps[j];
          if (!s?.move.captured) return false;
          const bySlider =
            s.move.from === slider.square && s.move.to === target.square && s.move.captured === target.piece;
          const byMover = j === k + 2 && s.move.from === move.to && VALUE[s.move.captured] >= 3;
          // От вскрытого шаха закрылись фигурой, и её забрали.
          const throughCheck = target.piece === 'k' && s.move.from === slider.square && VALUE[s.move.captured] >= 3;
          return bySlider || byMover || throughCheck;
        });
        const tookWithCheck = target.piece === 'k' && move.captured !== undefined && VALUE[move.captured] >= 3;
        if (confirmed || tookWithCheck) {
          return {
            mover: { piece: move.promotion ?? move.piece, square: move.to },
            slider: { piece: slider.piece, square: slider.square },
            target: { piece: target.piece, square: target.square },
          };
        }
      }
    }
  }
  return null;
}
