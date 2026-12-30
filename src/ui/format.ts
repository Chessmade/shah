/** Мелкие преобразования для показа. */
import { Chess, type Color } from 'chess.js';
import type { Explanation } from '../core/explain';

const GLYPH: Record<string, string> = { K: '♚', Q: '♛', R: '♜', B: '♝', N: '♞' };

/** Nf3 превращается в ♞f3: так запись понятна на любом языке. */
export function figurine(san: string): string {
  return san.replace(/[KQRBN]/g, (c) => `${GLYPH[c]}\uFE0E`);
}

export function sanOf(fen: string, uci: string | undefined): string {
  if (!uci) return '';
  try {
    return new Chess(fen).move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] }).san;
  } catch {
    return '';
  }
}

export const turnOf = (fen: string) => fen.split(' ')[1] as Color;

/** Поля, о которых говорит объяснение, и позиция, где их показать: до ошибки или после. */
export function squaresOf(e: Explanation): { when: 'before' | 'after'; squares: string[] } {
  switch (e.kind) {
    case 'undefended':
    case 'attacked':
      return { when: 'after', squares: [e.target.square] };
    case 'badTrade':
      return { when: 'after', squares: [e.gave.square] };
    case 'backRank':
      return { when: 'after', squares: e.lost ? [e.lost.square] : [] };
    case 'missedCapture':
      return { when: 'before', squares: [e.target.square] };
    case 'fork':
      return { when: e.role === 'allowed' ? 'after' : 'before', squares: e.targets.map((t) => t.square) };
    case 'pin':
      return { when: e.role === 'allowed' ? 'after' : 'before', squares: [e.pinned.square, e.behind.square] };
    case 'discovered':
      return { when: e.role === 'allowed' ? 'after' : 'before', squares: [e.target.square] };
    default:
      return { when: 'after', squares: [] };
  }
}
