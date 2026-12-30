/** Общие помощники для распознавания приёмов. */
import { Chess, type Color, type PieceSymbol, type Square } from 'chess.js';
import { bestCaptureOn, VALUE } from '../exchange';

export interface PieceAt {
  piece: PieceSymbol;
  square: string;
}

export interface Placed extends PieceAt {
  color: Color;
}

export function pieces(chess: Chess, color?: Color): Placed[] {
  const out: Placed[] = [];
  for (const row of chess.board()) {
    for (const cell of row) {
      if (cell && (!color || cell.color === color)) {
        out.push({ piece: cell.type, square: cell.square, color: cell.color });
      }
    }
  }
  return out;
}

export function attacks(chess: Chess, from: string, to: string, color: Color): boolean {
  return chess.attackers(to as Square, color).includes(from as Square);
}

export function isDefended(chess: Chess, square: string, by: Color): boolean {
  return chess.attackers(square as Square, by).length > 0;
}

const xy = (s: string): [number, number] => [s.charCodeAt(0) - 97, Number(s[1]) - 1];
const name = (x: number, y: number) => String.fromCharCode(97 + x) + (y + 1);

/** Шаг по прямой от a к b или null, если поля не на одной линии. */
function direction(a: string, b: string): [number, number] | null {
  const [ax, ay] = xy(a);
  const [bx, by] = xy(b);
  const dx = bx - ax;
  const dy = by - ay;
  if ((dx === 0 && dy === 0) || (dx !== 0 && dy !== 0 && Math.abs(dx) !== Math.abs(dy))) return null;
  return [Math.sign(dx), Math.sign(dy)];
}

/** Лежит ли поле mid строго между a и b на одной прямой. */
export function isBetween(a: string, mid: string, b: string): boolean {
  const d1 = direction(a, mid);
  const d2 = direction(mid, b);
  return Boolean(d1 && d2 && d1[0] === d2[0] && d1[1] === d2[1]);
}

/** Первая фигура за полем through, если смотреть от from. */
export function firstBehind(chess: Chess, from: string, through: string): Placed | null {
  const d = direction(from, through);
  if (!d) return null;
  let [x, y] = xy(through);
  for (;;) {
    x += d[0];
    y += d[1];
    if (x < 0 || x > 7 || y < 0 || y > 7) return null;
    const square = name(x, y);
    const p = chess.get(square as Square);
    if (p) return { piece: p.type, square, color: p.color };
  }
}

export const isSlider = (p: PieceSymbol) => p === 'b' || p === 'r' || p === 'q';

/** Удар по этой цели действительно опасен: она дороже нападающего или ничем не защищена. */
export function isRealTarget(chess: Chess, target: Placed, attacker: PieceSymbol): boolean {
  if (target.piece === 'k') return true;
  if (target.piece === 'p') return false;
  return VALUE[target.piece] > VALUE[attacker] || !isDefended(chess, target.square, target.color);
}

/** Соперник может забрать эту фигуру без потерь. Тогда её угроза ничего не стоит. */
export function canBeTaken(fen: string, square: string): boolean {
  const capture = bestCaptureOn(new Chess(fen), square);
  return capture !== null && capture.gain >= 0;
}
