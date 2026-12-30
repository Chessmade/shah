/**
 * Выбирает причину ошибки. Текстов здесь нет: только вид ошибки и фигуры,
 * слова подставляет словарь выбранного языка.
 *
 * Правило: причину называем, только если её подтверждает линия движка.
 * Иначе возвращаем unclear.
 */
import { Chess, type Move } from 'chess.js';
import { matesIn, chancesFor, type Score } from './chances';
import { materialBalance, other, playLine, settledSwing, VALUE, type LineStep } from './exchange';
import { findBackRankLoss, isBackRankMate } from './motifs/backrank';
import type { PieceAt } from './motifs/board';
import { findBadTrade, findHanging, findMissedCapture, type HangCause } from './motifs/capture';
import { findDiscovered } from './motifs/discovered';
import { findFork } from './motifs/fork';
import { findPin } from './motifs/pin';

/** allowed: приём провёл соперник. missed: приём был у тебя, но не сыгран. */
export type Role = 'allowed' | 'missed';

export type Explanation =
  | { kind: 'missedMate'; mateIn: number }
  | { kind: 'allowedMate'; mateIn: number }
  | { kind: 'backRank'; mateIn?: number; lost?: PieceAt }
  | { kind: 'stalemate' }
  | { kind: 'attacked' | 'undefended'; target: PieceAt; attacker: PieceAt; cheaper: boolean; cause: HangCause }
  | { kind: 'badTrade'; gave: PieceAt; got: PieceAt; gotValue: number }
  | { kind: 'fork'; role: Role; forker: PieceAt; targets: PieceAt[] }
  | { kind: 'pin'; role: Role; pinned: PieceAt; pinner: PieceAt; behind: PieceAt; guarded?: PieceAt }
  | { kind: 'discovered'; role: Role; mover: PieceAt; slider: PieceAt; target: PieceAt }
  | { kind: 'missedCapture'; target: PieceAt; by: PieceAt; free: boolean; cheaper: boolean }
  /** materialLost: подтверждённая потеря в пешках, 0 если дело не в материале. */
  | { kind: 'unclear'; materialLost: number };

export interface ExplainInput {
  fenBefore: string;
  /** Сыгранный ход в записи e2e4. */
  played: string;
  scoreBefore: Score;
  scoreAfter: Score;
  /** Линия движка из позиции до ошибки. */
  bestLine: string[];
  /** Линия движка из позиции после ошибки. */
  punishLine: string[];
}

export function explain(input: ExplainInput): Explanation {
  const { fenBefore, scoreBefore, scoreAfter } = input;
  const played: Move = new Chess(fenBefore).move({
    from: input.played.slice(0, 2),
    to: input.played.slice(2, 4),
    promotion: input.played[4],
  });
  const me = played.color;
  const rival = other(me);
  const punish = playLine(played.after, input.punishLine, 30);
  const best = playLine(fenBefore, input.bestLine, 30);

  // 1. Маты: их движок считает точно.
  const hadMate = matesIn(scoreBefore, me);
  const stillMate = matesIn(scoreAfter, me);
  const rivalMate = matesIn(scoreAfter, rival);
  const wasLosingToMate = matesIn(scoreBefore, rival) !== null;
  const afterPlayed = new Chess(played.after);

  if (afterPlayed.isStalemate() && chancesFor(scoreBefore, me) >= 60) return { kind: 'stalemate' };

  const missed = hadMate !== null && stillMate === null;
  const allowed = rivalMate !== null && !wasLosingToMate;
  if (allowed && (!missed || rivalMate <= 3)) {
    const last = punish[punish.length - 1];
    const backRank = punish.length === rivalMate * 2 - 1 && last !== undefined && isBackRankMate(last.after);
    return backRank ? { kind: 'backRank', mateIn: rivalMate } : { kind: 'allowedMate', mateIn: rivalMate };
  }
  if (missed) return { kind: 'missedMate', mateIn: hadMate };

  // 2. Материал: сравниваем, что вышло в партии и что давал лучший ход.
  const punishShort = punish.slice(0, 12);
  const bestShort = best.slice(0, 12);
  const playedNow = materialBalance(played.after, me) - materialBalance(fenBefore, me);
  const got = playedNow + settledSwing(played.after, punishShort, me);
  const couldGet = settledSwing(fenBefore, bestShort, me);

  const lostMaterial = got <= -1 && got <= couldGet - 1;
  const missedGain = couldGet >= 1 && couldGet >= got + 1;

  const allowedReason = () => (lostMaterial ? explainLoss(fenBefore, played, punishShort, -got) : null);
  const missedReason = () => (missedGain ? explainMissedGain(played, bestShort, couldGet) : null);
  const reason = missedGain && couldGet > -got ? (missedReason() ?? allowedReason()) : (allowedReason() ?? missedReason());
  return reason ?? { kind: 'unclear', materialLost: lostMaterial ? -got : 0 };
}

function explainLoss(fenBefore: string, played: Move, steps: LineStep[], lost: number): Explanation | null {
  const backRank = findBackRankLoss(steps);
  if (backRank) return { kind: 'backRank', lost: backRank.lost };

  const trade = findBadTrade(played, steps);
  // gotValue: сколько всего вернулось по линии движка, вместе с отыгранным позже.
  const badTrade: Explanation | null = trade && {
    kind: 'badTrade',
    gave: trade.gave,
    got: trade.got,
    gotValue: VALUE[trade.gave.piece] - lost,
  };
  if (trade?.immediate) return badTrade;

  const pin = findPin(steps);
  if (pin?.guarded && lost >= 2) return { kind: 'pin', role: 'allowed', ...pin };

  const hang = findHanging(fenBefore, played, steps);
  const hanging: Explanation | null =
    hang && lost >= hang.net - 1
      ? {
          kind: hang.undefended ? 'undefended' : 'attacked',
          target: hang.target,
          attacker: hang.attacker,
          cheaper: hang.cheaper,
          cause: hang.cause,
        }
      : null;
  // Первое взятие само объясняет почти всю потерю.
  if (hanging && hang && hang.net >= lost - 1) return hanging;

  return tactic(steps, lost, 'allowed') ?? hanging ?? badTrade;
}

function explainMissedGain(played: Move, steps: LineStep[], gain: number): Explanation | null {
  const capture = findMissedCapture(played, steps);
  const missed: Explanation | null =
    capture && gain >= capture.net - 1
      ? { kind: 'missedCapture', target: capture.target, by: capture.by, free: capture.free, cheaper: capture.cheaper }
      : null;
  if (missed && capture && capture.net >= gain - 1) return missed;
  return tactic(steps, gain, 'missed') ?? missed;
}

function tactic(steps: LineStep[], swing: number, role: Role): Explanation | null {
  if (swing < 2) return null;
  const fork = findFork(steps);
  if (fork) return { kind: 'fork', role, ...fork };
  const discovered = findDiscovered(steps);
  if (discovered) return { kind: 'discovered', role, ...discovered };
  const pin = findPin(steps);
  if (pin) return { kind: 'pin', role, ...pin };
  return null;
}
