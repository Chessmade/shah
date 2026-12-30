import { describe, expect, it } from 'vitest';
import { explain } from '../src/core/explain';
import { cases, closeEngineAfterAll } from './diagnose';

closeEngineAfterAll();

cases('вилка', [
  { name: 'ферзь с шахом забирает коня', fen: 'rnbqkb1r/pp2pppp/3p1n2/2p5/4P3/2P2N2/PP1PBPPP/RNBQK2R b KQkq - 1 4', move: 'Nxe4', is: { kind: 'fork', role: 'allowed', forker: { piece: 'q', square: 'a4' } } },
  { name: 'конь на c7 бьёт короля и ладью', fen: 'rn2k2r/pp3ppp/8/1N6/8/8/PP3PPP/RN2K2R b KQkq - 0 1', move: 'h6', is: { kind: 'fork', role: 'allowed', forker: { piece: 'n', square: 'c7' } } },
  { name: 'своя вилка упущена', fen: 'q3k3/pp3ppp/8/1N6/8/8/PP3PPP/Q5K1 w - - 0 1', move: 'h3', is: { kind: 'fork', role: 'missed', forker: { piece: 'n', square: 'c7' } } },
  { name: 'НЕТ: поле c7 защищено слоном', fen: 'r3k2r/pp3ppp/3b4/1N6/8/8/PP3PPP/R3K2R b KQkq - 0 1', move: 'h6', not: 'fork' },
  { name: 'НЕТ: король отошёл, двойного удара нет', fen: 'rn2k2r/pp3ppp/8/1N6/8/8/PP3PPP/RN2K2R b KQkq - 0 1', move: 'O-O', not: 'fork' },
  { name: 'НЕТ: простой зевок коня', fen: 'rnbqkbnr/ppp2ppp/3p4/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R w KQkq - 0 3', move: 'Ng5', not: 'fork' },
]);

describe('без подтверждения линией причину не называем', () => {
  const fork = { fenBefore: 'r3k2r/pp3ppp/8/1N6/8/8/PP3PPP/R3K2R b KQkq - 0 1', played: 'h7h6' };
  const scores = { scoreBefore: { cp: 0 }, scoreAfter: { cp: 400 } };

  it('линии нет: позиция просто стала хуже', () => {
    expect(explain({ ...fork, ...scores, bestLine: [], punishLine: [] })).toEqual({ kind: 'unclear', materialLost: 0 });
  });

  it('конь прыгнул на c7, но в линии ничего не забрал', () => {
    const result = explain({
      ...fork, ...scores,
      bestLine: ['e8g8', 'e1g1'],
      punishLine: ['b5c7', 'e8d7', 'c7d5', 'h8d8', 'd5e3'],
    });
    expect(result).toEqual({ kind: 'unclear', materialLost: 0 });
  });

  it('материал потерян и по лучшей линии тоже: дело не в нём', () => {
    const result = explain({
      ...fork, ...scores,
      bestLine: ['a7a6', 'b5c7', 'e8d7', 'c7a8', 'h8a8'],
      punishLine: ['b5c7', 'e8d7', 'c7a8', 'h8a8'],
    });
    expect(result.kind).toBe('unclear');
  });
});
