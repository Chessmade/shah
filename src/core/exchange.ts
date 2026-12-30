/** Подсчёт материала и разменов на одном поле. */
import { Chess, type Color, type Move, type PieceSymbol, type Square } from 'chess.js';

export const VALUE: Record<PieceSymbol, number> = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 100 };

export const other = (c: Color): Color => (c === 'w' ? 'b' : 'w');

/** Материал стороны color минус материал соперника. Короли не считаются. */
export function materialBalance(fen: string, color: Color): number {
  let sum = 0;
  for (const ch of fen.split(' ')[0]) {
    const p = ch.toLowerCase();
    if (!'pnbrq'.includes(p) || p === '/') continue;
    sum += (ch === p ? 'b' : 'w') === color ? VALUE[p as PieceSymbol] : -VALUE[p as PieceSymbol];
  }
  return sum;
}

export interface CaptureResult {
  gain: number;
  move: Move;
}

/**
 * Лучший размен на поле square для стороны, чей сейчас ход.
 * Бьём самой дешёвой фигурой; соперник волен отбить или остановиться.
 * Считаются только возможные по правилам взятия, поэтому связанные фигуры не участвуют.
 */
export function bestCaptureOn(chess: Chess, square: string): CaptureResult | null {
  const captures = chess.moves({ verbose: true }).filter((m) => m.to === square && m.captured);
  if (captures.length === 0) return null;
  captures.sort((a, b) => VALUE[a.piece] - VALUE[b.piece] || promoValue(b) - promoValue(a));
  const move = captures[0];
  chess.move(move.san);
  const reply = bestCaptureOn(chess, square);
  chess.undo();
  const gain = VALUE[move.captured!] + promoValue(move) - Math.max(0, reply?.gain ?? 0);
  return { gain, move };
}

function promoValue(m: Move): number {
  return m.promotion ? VALUE[m.promotion] - 1 : 0;
}

/**
 * Та же позиция, но ход у стороны color. null, если так сделать нельзя:
 * король другой стороны оказался бы под шахом, а ход не у него.
 */
export function withTurn(fen: string, color: Color): Chess | null {
  const parts = fen.split(' ');
  if (parts[1] !== color) {
    parts[1] = color;
    parts[3] = '-';
  }
  try {
    const chess = new Chess(parts.join(' '));
    const king = chess.findPiece({ type: 'k', color: other(color) })[0];
    if (king && chess.isAttacked(king, color)) return null;
    return chess;
  } catch {
    return null;
  }
}

/** Сколько материала сторона by выигрывает взятием на square, будь сейчас её ход. */
export function threatOn(fen: string, square: string, by: Color): number {
  const chess = withTurn(fen, by);
  if (!chess) return 0;
  return bestCaptureOn(chess, square)?.gain ?? 0;
}

export interface LineStep {
  move: Move;
  before: string;
  after: string;
}

/** Проигрывает линию движка. Останавливается на первом ходе, который не удалось сделать. */
export function playLine(fen: string, ucis: string[], maxPlies = 12): LineStep[] {
  const chess = new Chess(fen);
  const steps: LineStep[] = [];
  for (const uci of ucis.slice(0, maxPlies)) {
    try {
      const move = chess.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] });
      steps.push({ move, before: move.before, after: move.after });
    } catch {
      break;
    }
  }
  return steps;
}

/**
 * Насколько изменился материал стороны color к первому спокойному моменту линии.
 * Спокойный момент: три полухода подряд без взятий и шахов, но не раньше шестого:
 * вилка или связка часто забирает фигуру только через ход. Если линия оборвалась
 * посреди размена, доигрываем размен на последнем поле подсчётом.
 */
export function settledSwing(startFen: string, steps: LineStep[], color: Color): number {
  const start = materialBalance(startFen, color);
  const noisy = (s: LineStep) => Boolean(s.move.captured || s.move.promotion || s.move.san.endsWith('+'));
  for (let i = 5; i < steps.length; i++) {
    if (!noisy(steps[i]) && !noisy(steps[i - 1]) && !noisy(steps[i - 2])) {
      return materialBalance(steps[i].after, color) - start;
    }
  }
  const last = steps[steps.length - 1];
  if (!last) return 0;
  let swing = materialBalance(last.after, color) - start;
  if (last.move.captured) {
    const reply = bestCaptureOn(new Chess(last.after), last.move.to as Square);
    if (reply && reply.gain > 0) swing += last.move.color === color ? -reply.gain : reply.gain;
  }
  return swing;
}
