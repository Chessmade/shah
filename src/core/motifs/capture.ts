/** Всё, что решается взятием на одном поле: фигура под боем, без защиты, плохой размен, упущенное взятие. */
import { Chess, type Move, type Square } from 'chess.js';
import { bestCaptureOn, other, threatOn, VALUE, type LineStep } from '../exchange';
import { isBetween, type PieceAt } from './board';

/** Почему фигура оказалась под ударом. */
export type HangCause = 'movedThere' | 'leftDefense' | 'openedLine' | 'ignored' | 'other';

export interface HangingFound {
  /** true: защиты нет совсем. false: защита есть, но размен всё равно невыгоден. */
  undefended: boolean;
  /** Нападающий дешевле цели. Иначе дело в числе нападающих. */
  cheaper: boolean;
  /** Чистая потеря на этом поле с учётом размена. */
  net: number;
  target: PieceAt;
  attacker: PieceAt;
  cause: HangCause;
}

export function findHanging(fenBefore: string, played: Move, steps: LineStep[]): HangingFound | null {
  const hit = steps[0];
  if (!hit?.move.captured || hit.move.captured === 'p') return null;
  const { to, from, piece, captured } = hit.move;
  const recapture = bestCaptureOn(new Chess(hit.after), to);
  if (recapture && VALUE[captured] - recapture.gain < 1) return null;
  return {
    undefended: recapture === null,
    cheaper: VALUE[piece] < VALUE[captured],
    net: VALUE[captured] - Math.max(0, recapture?.gain ?? 0),
    target: { piece: captured, square: to },
    attacker: { piece, square: from },
    cause: hangCause(fenBefore, played, to, from),
  };
}

function hangCause(fenBefore: string, played: Move, square: string, attackerFrom: string): HangCause {
  if (played.to === square) return 'movedThere';
  if (threatOn(fenBefore, square, other(played.color)) > 0) return 'ignored';
  if (isBetween(attackerFrom, played.from, square)) return 'openedLine';
  const guards = new Chess(fenBefore).attackers(square as Square, played.color);
  if (guards.includes(played.from)) return 'leftDefense';
  return 'other';
}

export interface TradeFound {
  gave: PieceAt;
  got: PieceAt;
  /** Соперник отбил сразу, а не после промежуточного шаха. */
  immediate: boolean;
}

/** Сыгранный ход сам был взятием, и соперник отбил более дорогую фигуру. */
export function findBadTrade(played: Move, steps: LineStep[]): TradeFound | null {
  // Соперник отбивает сразу или после промежуточного шаха.
  const first = steps[0]?.move;
  const immediate = first?.to === played.to;
  const reply = !immediate && first?.san.endsWith('+') ? steps[2]?.move : first;
  if (!played.captured || !reply || reply.to !== played.to || reply.captured !== played.piece) return null;
  if (VALUE[played.piece] <= VALUE[played.captured]) return null;
  return {
    gave: { piece: played.piece, square: played.to },
    got: { piece: played.captured, square: played.to },
    immediate,
  };
}

export interface MissedCaptureFound {
  target: PieceAt;
  by: PieceAt;
  /** Соперник не смог бы отбить. */
  free: boolean;
  cheaper: boolean;
  /** Чистый выигрыш на этом поле с учётом размена. */
  net: number;
}

export function findMissedCapture(played: Move, bestSteps: LineStep[]): MissedCaptureFound | null {
  const best = bestSteps[0];
  if (!best?.move.captured) return null;
  const { to, from, piece, captured } = best.move;
  // То же взятие другой фигурой упущенным не считается.
  if (played.to === to) return null;
  const recapture = bestCaptureOn(new Chess(best.after), to);
  if (recapture && VALUE[captured] - recapture.gain < 1) return null;
  return {
    target: { piece: captured, square: to },
    by: { piece, square: from },
    free: recapture === null,
    cheaper: VALUE[piece] < VALUE[captured],
    net: VALUE[captured] - Math.max(0, recapture?.gain ?? 0),
  };
}
