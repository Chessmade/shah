/** Слабость последней горизонтали: король заперт своими же фигурами. */
import { Chess, type Square } from 'chess.js';
import { other, type LineStep } from '../exchange';
import type { PieceAt } from './board';

/** Мат ладьёй или ферзём по последней горизонтали, где выход королю закрыли свои фигуры. */
export function isBackRankMate(fen: string): boolean {
  const chess = new Chess(fen);
  if (!chess.isCheckmate()) return false;
  const victim = chess.turn();
  const king = chess.findPiece({ type: 'k', color: victim })[0];
  const homeRank = victim === 'w' ? '1' : '8';
  if (!king || king[1] !== homeRank) return false;

  const checkers = chess.attackers(king, other(victim));
  const alongRank = checkers.some((sq) => {
    const p = chess.get(sq);
    return sq[1] === homeRank && (p?.type === 'r' || p?.type === 'q');
  });
  if (!alongRank) return false;

  const nextRank = victim === 'w' ? '2' : '7';
  const file = king.charCodeAt(0);
  const exits = [file - 1, file, file + 1]
    .filter((f) => f >= 97 && f <= 104)
    .map((f) => (String.fromCharCode(f) + nextRank) as Square);
  const blocked = exits.filter((sq) => chess.get(sq)?.color === victim).length;
  return blocked >= exits.length - 1;
}

/** Есть ли мат по последней горизонтали одними шахами, если король может только прикрываться. */
function forcesBackRankMate(chess: Chess, checks: number): boolean {
  return chess.moves({ verbose: true }).some((m) => {
    if (m.san.endsWith('#')) return isBackRankMate(m.after);
    if (checks <= 1 || !m.san.endsWith('+')) return false;
    const replies = new Chess(m.after).moves({ verbose: true });
    return replies.every((r) => forcesBackRankMate(new Chess(r.after), checks - 1));
  });
}

/** Соперник берёт фигуру, а отбить нельзя: любой ответный удар на этом поле пропускает мат. */
export function findBackRankLoss(steps: LineStep[]): { lost: PieceAt } | null {
  const first = steps[0];
  if (!first?.move.captured) return null;
  const { to, captured } = first.move;
  const chess = new Chess(first.after);
  const recaptures = chess.moves({ verbose: true }).filter((m) => m.to === to);
  if (recaptures.length === 0) return null;
  const allLoseToMate = recaptures.every((r) => forcesBackRankMate(new Chess(r.after), 2));
  return allLoseToMate ? { lost: { piece: captured, square: to } } : null;
}
