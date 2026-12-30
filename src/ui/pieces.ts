/** Фигуры нарисованы специально для «Шах», лицензия та же, что у проекта (GPL-3.0). */
import type { Color, PieceSymbol } from 'chess.js';

const BASE = '<rect x="23" y="80" width="54" height="11" rx="5"/>';

const SHAPES: Record<PieceSymbol, string> = {
  p: `<path d="M42 48h16c0 13 5 23 12 32H30c7-9 12-19 12-32z"/><circle cx="50" cy="33" r="14"/><rect x="36" y="45" width="28" height="8" rx="4"/>${BASE}`,
  r: `<path d="M27 17h11v9h7v-9h10v9h7v-9h11v20l-8 7v24l6 12H29l6-12V44l-8-7z"/><path class="line" d="M35 44h30M35 68h30"/>${BASE}`,
  n: `<path d="M31 80c1-15 17-20 19-31-4 4-9 4-13 4l-8 7c-5 3-12-1-11-7 1-7 7-11 9-18 2-8 6-12 11-15l1-11 9 7c20 1 31 17 30 38 0 10-2 18-2 26z"/><path class="line" d="M52 27c12 4 17 15 17 28"/><circle class="eye" cx="40" cy="32" r="3.2"/>${BASE}`,
  b: `<path d="M42 62h16c1 9 6 14 13 18H29c7-4 12-9 13-18z"/><path d="M50 19c17 10 21 26 12 38H38c-9-12-5-28 12-38z"/><circle cx="50" cy="15" r="6"/><path class="line" d="M57 30L47 43"/><rect x="33" y="56" width="34" height="8" rx="4"/>${BASE}`,
  q: `<path d="M21 31l13 19 2-26 11 23 3-28 3 28 11-23 2 26 13-19-8 36 3 13H26l3-13z"/><circle cx="20" cy="28" r="5"/><circle cx="36" cy="21" r="5"/><circle cx="50" cy="15" r="5.5"/><circle cx="64" cy="21" r="5"/><circle cx="80" cy="28" r="5"/><path class="line" d="M29 67h42"/>${BASE}`,
  k: `<path d="M45.500 5h9v8h8v9h-8v10h-9V22h-8v-9h8z"/><path d="M50 34c7-9 29-8 29 11 0 12-8 17-10 23l3 12H28l3-12c-2-6-10-11-10-23 0-19 22-20 29-11z"/><path class="line" d="M50 34v20M31 68h38"/>${BASE}`,
};

export function pieceSvg(piece: PieceSymbol, color: Color): string {
  return `<svg class="piece-art ${color}" viewBox="0 0 100 100" aria-hidden="true" focusable="false">${SHAPES[piece]}</svg>`;
}
