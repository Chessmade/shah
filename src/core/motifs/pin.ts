/** Связка: фигура не может уйти, потому что за ней стоит король или более ценная фигура. */
import { Chess, type Color } from 'chess.js';
import { other, VALUE, type LineStep } from '../exchange';
import { attacks, canBeTaken, firstBehind, isSlider, pieces, type PieceAt } from './board';

export interface PinFound {
  pinned: PieceAt;
  pinner: PieceAt;
  behind: PieceAt;
  /** Если связан защитник: фигура, которую из-за этого потеряли. */
  guarded?: PieceAt;
}

export function pinsAgainst(chess: Chess, victim: Color): PinFound[] {
  const found: PinFound[] = [];
  const attacker = other(victim);
  for (const s of pieces(chess, attacker).filter((p) => isSlider(p.piece))) {
    for (const p of pieces(chess, victim)) {
      if (p.piece === 'k' || !attacks(chess, s.square, p.square, attacker)) continue;
      const b = firstBehind(chess, s.square, p.square);
      if (!b || b.color !== victim) continue;
      const worth = b.piece === 'k' || (VALUE[b.piece] > VALUE[p.piece] && VALUE[b.piece] > VALUE[s.piece]);
      if (!worth) continue;
      found.push({
        pinned: { piece: p.piece, square: p.square },
        pinner: { piece: s.piece, square: s.square },
        behind: { piece: b.piece, square: b.square },
      });
    }
  }
  return found;
}

export function findPin(steps: LineStep[]): PinFound | null {
  const first = steps[0];
  if (!first) return null;
  const { move, after } = first;
  const victim = other(move.color);
  const chess = new Chess(after);
  const pins = pinsAgainst(chess, victim);

  // Защитник связан с королём и не может отбить.
  if (move.captured) {
    const canRecapture = chess.moves({ verbose: true }).some((m) => m.to === move.to);
    if (!canRecapture) {
      const pin = pins.find((p) => p.behind.piece === 'k' && attacks(chess, p.pinned.square, move.to, victim));
      if (pin) return { ...pin, guarded: { piece: move.captured, square: move.to } };
    }
  }

  // Связанную фигуру забирают: ход создал связку или добавил удар по связанной фигуре.
  for (const pin of pins) {
    if (pin.pinned.piece === 'p') continue;
    const relevant = pin.pinner.square === move.to || attacks(chess, move.to, pin.pinned.square, move.color);
    if (!relevant || canBeTaken(after, pin.pinner.square)) continue;
    for (const j of [2, 4]) {
      const s = steps[j];
      const stayed = !steps.slice(1, j).some((x) => x.move.from === pin.pinned.square || x.move.to === pin.pinned.square);
      if (s && stayed && s.move.to === pin.pinned.square && s.move.captured === pin.pinned.piece) return pin;
    }
  }
  return null;
}
