/** Разбор записи партии: PGN или просто список ходов. Интерфейса здесь нет. */
import { Chess, type Color, type Move, type PieceSymbol } from 'chess.js';

export interface PlyMove {
  san: string;
  uci: string;
  from: string;
  to: string;
  piece: PieceSymbol;
  captured?: PieceSymbol;
  color: Color;
  /** Номер хода, как в записи партии: 1, 1, 2, 2, ... */
  moveNo: number;
  fenBefore: string;
  fenAfter: string;
}

export interface GameRecord {
  headers: Record<string, string>;
  startFen: string;
  moves: PlyMove[];
  /** В тексте было несколько партий, взята первая. */
  tookFirstOfMany: boolean;
}

export type ParseErrorCode =
  | 'empty'
  | 'tooLong'
  | 'noMoves'
  | 'badStartPosition'
  | 'unclosedComment'
  | 'notAMove'
  | 'illegalMove'
  | 'ambiguousMove'
  | 'gameAlreadyOver';

export class ParseError extends Error {
  constructor(
    readonly code: ParseErrorCode,
    readonly details: { token?: string; moveNo?: number; color?: Color; options?: string[] } = {},
  ) {
    super(`${code} ${details.token ?? ''}`.trim());
    this.name = 'ParseError';
  }
}

export const MAX_INPUT_LENGTH = 200_000;
const RESULT = /^(1-0|0-1|1\/2-1\/2|½-½|\*)$/;

export function toPlyMove(m: Move): PlyMove {
  return {
    san: m.san,
    uci: m.from + m.to + (m.promotion ?? ''),
    from: m.from,
    to: m.to,
    piece: m.piece,
    captured: m.captured,
    color: m.color,
    moveNo: Number(m.before.split(' ')[5]),
    fenBefore: m.before,
    fenAfter: m.after,
  };
}

/** Русские буквы фигур и похожие на латиницу кириллические буквы. */
export function normalizeToken(raw: string): string {
  let s = raw.replace(/[–—−]/g, '-').replace(/[!?]+$/g, '');
  if (/^[0OoОо]-[0OoОо]-[0OoОо][+#]?$/.test(s)) return 'O-O-O';
  if (/^[0OoОо]-[0OoОо][+#]?$/.test(s)) return 'O-O';
  s = s
    .replace(/^Кр/i, 'K')
    .replace(/^Ф/, 'Q')
    .replace(/^Л/, 'R')
    .replace(/^С/, 'B')
    .replace(/^К/, 'N')
    .replace(/([1-8]=?)Ф/, '$1Q')
    .replace(/([1-8]=?)Л/, '$1R')
    .replace(/([1-8]=?)С/, '$1B')
    .replace(/([1-8]=?)К/, '$1N');
  const lookalikes: Record<string, string> = { а: 'a', в: 'b', с: 'c', е: 'e', х: 'x', Х: 'x', '×': 'x', ':': 'x' };
  return s.replace(/[авсехХ×:]/g, (c) => lookalikes[c]);
}

type Match = { ok: Move } | { error: 'notAMove' | 'illegalMove' } | { error: 'ambiguousMove'; options: string[] };

/** Находит ход по записи. Понимает e4, Nf3, Кf3, e2e4, e2-e4, Ng1-f3, e8=Q, 0-0. */
export function matchMove(chess: Chess, raw: string): Match {
  const token = normalizeToken(raw);
  const legal = chess.moves({ verbose: true });

  if (token === 'O-O' || token === 'O-O-O') {
    const found = legal.find((m) => m.san.replace(/[+#]/, '') === token);
    return found ? { ok: found } : { error: 'illegalMove' };
  }

  const m = /^([KQRBN])?([a-h])?([1-8])?[x-]?([a-h][1-8])(?:=?([QRBNqrbn]))?(?:e\.?p\.?)?[+#]*$/.exec(token);
  if (!m) return { error: 'notAMove' };
  const [, piece, file, rank, to, promo] = m;
  const isCoordinates = !piece && file && rank;

  let found = legal.filter(
    (v) =>
      v.to === to &&
      (isCoordinates || v.piece === (piece ? piece.toLowerCase() : 'p')) &&
      (!file || v.from[0] === file) &&
      (!rank || v.from[1] === rank),
  );
  if (found.some((v) => v.promotion)) {
    // Если фигуру превращения не написали, почти всегда имеют в виду ферзя.
    found = found.filter((v) => v.promotion === (promo ? promo.toLowerCase() : 'q'));
  } else if (promo) {
    found = [];
  }

  if (found.length === 1) return { ok: found[0] };
  if (found.length === 0) return { error: 'illegalMove' };
  return { error: 'ambiguousMove', options: found.map((v) => v.san) };
}

function readHeaders(text: string): { headers: Record<string, string>; body: string; many: boolean } {
  const headers: Record<string, string> = {};
  const lines = text.split('\n');
  const body: string[] = [];
  let sawMoves = false;
  let many = false;
  let inComment = false;
  for (const line of lines) {
    const tag = inComment ? null : /^\s*\[\s*([A-Za-z0-9_]+)\s+"(.*)"\s*\]\s*$/.exec(line);
    if (tag) {
      if (sawMoves) {
        many = true;
        break;
      }
      headers[tag[1]] = tag[2].replace(/\\(["\\])/g, '$1');
      continue;
    }
    if (line.trim()) sawMoves = true;
    for (const c of line) {
      if (c === '{') inComment = true;
      else if (c === '}') inComment = false;
    }
    body.push(line);
  }
  return { headers, body: body.join('\n'), many };
}

/** Убирает комментарии, варианты в скобках и оценки вида $1. */
function stripNotes(body: string): string {
  let out = '';
  let depth = 0;
  for (let i = 0; i < body.length; i++) {
    const c = body[i];
    if (c === '{') {
      const end = body.indexOf('}', i);
      if (end < 0) throw new ParseError('unclosedComment');
      i = end;
      out += ' ';
    } else if (c === ';') {
      const end = body.indexOf('\n', i);
      i = end < 0 ? body.length : end;
      out += ' ';
    } else if (c === '(') {
      depth++;
    } else if (c === ')') {
      if (depth > 0) depth--;
      out += ' ';
    } else if (depth === 0) {
      out += c;
    }
  }
  if (depth > 0) throw new ParseError('unclosedComment');
  return out.replace(/\$\d+/g, ' ');
}

export function parseGame(input: string): GameRecord {
  const text = input.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');
  if (!text.trim()) throw new ParseError('empty');
  if (text.length > MAX_INPUT_LENGTH) throw new ParseError('tooLong');

  const { headers, body, many } = readHeaders(text);

  let chess: Chess;
  try {
    chess = headers.FEN ? new Chess(headers.FEN) : new Chess();
  } catch {
    throw new ParseError('badStartPosition', { token: headers.FEN });
  }
  const startFen = chess.fen();

  const tokens = stripNotes(body)
    // «1.e4», «1...e5», «12. … Nf6»: номер хода отделяем от самого хода.
    .replace(/(^|\s)\d{1,3}\s*(?:\.+|…|\))\s*(?:\.+|…)?/g, '$1 ')
    .split(/[\s,]+/)
    .filter((t) => t && !/^\d{1,3}$/.test(t) && !/^[.…!?+\-=]+$/.test(t) && !/^e\.?p\.?$/.test(t));

  const moves: PlyMove[] = [];
  let tookFirstOfMany = many;
  for (let i = 0; i < tokens.length; i++) {
    const token = tokens[i];
    if (RESULT.test(token)) {
      if (i < tokens.length - 1) tookFirstOfMany = true;
      break;
    }
    const where = { token, moveNo: chess.moveNumber(), color: chess.turn() };
    if (chess.isCheckmate() || chess.isStalemate()) throw new ParseError('gameAlreadyOver', where);
    const match = matchMove(chess, token);
    if ('error' in match) {
      throw new ParseError(match.error, 'options' in match ? { ...where, options: match.options } : where);
    }
    moves.push(toPlyMove(chess.move(match.ok.san)));
  }
  if (moves.length === 0) throw new ParseError('noMoves');
  return { headers, startFen, moves, tookFirstOfMany };
}
