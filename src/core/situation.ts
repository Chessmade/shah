/**
 * Факты об ошибке простыми словами. На них опираются условия реплик в voices.ts.
 * Здесь ничего не угадывается: всё взято из готового объяснения и линии движка.
 */
import { Chess, type Color, type PieceSymbol, type Square } from 'chess.js';
import { VOICES, type Voice } from '../voices';
import type { Mistake } from './analyze';
import { other, playLine } from './exchange';
import type { Explanation } from './explain';

export interface Situation {
  /** Вид ошибки: undefended, attacked, badTrade, fork, pin, discovered, missedCapture, missedMate, allowedMate, backRank, stalemate, unclear. */
  kind: Explanation['kind'];
  /** Фигура, с которой случилась беда: съеденная, связанная, отданная, не взятая. */
  victim?: PieceSymbol;
  /** Какую фигуру игрока из-за этой ошибки съели, неважно каким приёмом. */
  lostPiece?: PieceSymbol;
  /** Пострадавшей фигурой пошли этим самым ходом. */
  victimJustMoved: boolean;
  /** Какая фигура соперника её забрала. */
  takenBy?: PieceSymbol;
  /** Приём провёл соперник. Если нет, значит, игрок упустил свой. */
  byRival: boolean;
  /** Взять можно было бесплатно: отбить соперник не мог. */
  free: boolean;
  /** Вилка: на какие фигуры напали. */
  targets: PieceSymbol[];
  /** Вилка: ферзь ушёл, а ладью забрали. */
  queenLeftRookLost: boolean;
  /** Связка: кто стоит за связанной фигурой. */
  behind?: PieceSymbol;
  /** Связка: потеряли саму связанную фигуру, а не ту, которую она защищала. */
  pinnedPieceLost: boolean;
  /** Вскрытое нападение: какая фигура отошла и открыла линию. */
  opener?: PieceSymbol;
  /** Игрок получает мат. */
  getsMated: boolean;
  /** Мат на последней горизонтали, и все выходы королю закрыли его пешки. */
  lockedByOwnPawns: boolean;
  /** Шансы игрока до ошибки, от 0 до 100. */
  chancesBefore: number;
}

export function situationOf(m: Mistake): Situation {
  const e = m.explanation;
  const facts: Situation = {
    kind: e.kind,
    victimJustMoved: false,
    byRival: !('role' in e) || e.role === 'allowed',
    free: false,
    targets: [],
    queenLeftRookLost: false,
    pinnedPieceLost: false,
    getsMated: false,
    lockedByOwnPawns: false,
    chancesBefore: m.chancesBefore,
  };
  const line = playLine(m.move.fenAfter, m.punishLine, 40);

  switch (e.kind) {
    case 'undefended':
    case 'attacked':
      return {
        ...facts,
        victim: e.target.piece,
        lostPiece: e.target.piece,
        victimJustMoved: e.cause === 'movedThere',
        takenBy: e.attacker.piece,
      };
    case 'badTrade': {
      const taking = line.find((s) => s.move.to === e.gave.square && s.move.captured === e.gave.piece);
      return {
        ...facts,
        victim: e.gave.piece,
        lostPiece: e.gave.piece,
        victimJustMoved: true,
        takenBy: taking?.move.piece,
      };
    }
    case 'missedCapture':
      return { ...facts, victim: e.target.piece, free: e.free };
    case 'fork': {
      const at = (p: PieceSymbol) => e.targets.find((t) => t.piece === p)?.square;
      const taking = line.findIndex((s) => s.move.from === e.forker.square && s.move.captured);
      const queenLeft = line.slice(0, Math.max(0, taking)).some((s) => s.move.piece === 'q' && s.move.from === at('q'));
      return {
        ...facts,
        targets: e.targets.map((t) => t.piece),
        lostPiece: e.role === 'allowed' ? line[taking]?.move.captured : undefined,
        queenLeftRookLost: queenLeft && line[taking].move.captured === 'r',
      };
    }
    case 'pin':
      return {
        ...facts,
        victim: e.pinned.piece,
        lostPiece: e.role === 'allowed' ? (e.guarded ?? e.pinned).piece : undefined,
        behind: e.behind.piece,
        pinnedPieceLost: !e.guarded,
      };
    case 'discovered': {
      // Забрать могла и открывшаяся фигура, и та, что отошла.
      const taking = line.find(
        (s, i) =>
          i > 0 && s.move.captured && s.move.captured !== 'p' && [e.slider.square, e.mover.square].includes(s.move.from),
      );
      return {
        ...facts,
        victim: e.target.piece,
        lostPiece: e.role === 'allowed' ? taking?.move.captured : undefined,
        opener: e.mover.piece,
      };
    }
    case 'allowedMate':
      return { ...facts, getsMated: true };
    case 'backRank': {
      const last = line[line.length - 1];
      return {
        ...facts,
        lostPiece: e.lost?.piece,
        getsMated: e.mateIn !== undefined,
        lockedByOwnPawns: e.mateIn !== undefined && last !== undefined && pawnsLockKing(last.after),
      };
    }
    default:
      return facts;
  }
}

/** Все поля перед королём, которому поставили мат, заняты его собственными пешками. */
function pawnsLockKing(fen: string): boolean {
  const chess = new Chess(fen);
  if (!chess.isCheckmate()) return false;
  const color = chess.turn();
  const king = chess.findPiece({ type: 'k', color })[0];
  const rank = color === 'w' ? '2' : '7';
  const file = king.charCodeAt(0);
  return [file - 1, file, file + 1]
    .filter((f) => f >= 97 && f <= 104)
    .every((f) => {
      const p = chess.get((String.fromCharCode(f) + rank) as Square);
      return p?.type === 'p' && p.color === color;
    });
}

export interface Spoken {
  text: string;
  piece: PieceSymbol;
  color: Color;
}

/** Реплика для одной ошибки или null, если ни одна не подходит точно. */
export function voiceFor(m: Mistake, voices: Voice[] = VOICES): Spoken | null {
  const s = situationOf(m);
  const voice = voices.find((v) => v.when(s));
  if (!voice) return null;
  const piece = voice.piece === 'victim' ? s.victim : voice.piece;
  if (!piece) return null;
  const me = m.move.color;
  return { text: voice.text, piece, color: voice.side === 'mine' ? me : other(me) };
}

export const MAX_VOICES = 2;

/** Не больше двух реплик за партию: на самых больших ошибках и без повторов. Ключ: номер полухода. */
export function pickVoices(mistakes: Mistake[], voices: Voice[] = VOICES): Map<number, Spoken> {
  const picked = new Map<number, Spoken>();
  const used = new Set<string>();
  const loss = (m: Mistake) => m.chancesBefore - m.chancesAfter;
  for (const m of [...mistakes].sort((a, b) => loss(b) - loss(a))) {
    if (picked.size >= MAX_VOICES) break;
    const spoken = voiceFor(m, voices);
    if (!spoken || used.has(spoken.text)) continue;
    used.add(spoken.text);
    picked.set(m.ply, spoken);
  }
  return picked;
}
