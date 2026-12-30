import { afterAll, describe, expect, it } from 'vitest';
import { analyzeGame, findMistakes, judgeAttempt, NODES_DEEP } from '../src/core/analyze';
import { chancesFor, whiteChances } from '../src/core/chances';
import { parseGame } from '../src/core/game';
import { AnalysisCancelled, parseInfo } from '../src/core/uci';
import { EXAMPLE_PGN } from '../src/example';
import kk from '../src/i18n/kk';
import ru from '../src/i18n/ru';
import { nodeEngine } from './node-engine';

const engine = nodeEngine();
afterAll(() => engine.close());

describe('шансы', () => {
  it('равная позиция 50 на 50, мат 100 или 0', () => {
    expect(whiteChances({ cp: 0 })).toBe(50);
    expect(whiteChances({ mate: 3 })).toBe(100);
    expect(chancesFor({ mate: 3 }, 'b')).toBe(0);
  });
  it('оценка движка переводится на сторону белых', () => {
    expect(parseInfo('info depth 10 score cp 35 nodes 1 pv e7e5 g1f3', 'b')).toEqual({ score: { cp: -35 }, depth: 10, pv: ['e7e5', 'g1f3'] });
    expect(parseInfo('info depth 10 score cp 35 lowerbound pv e7e5', 'b')).toBeNull();
  });
});

describe('проверка ответа в тренировке', () => {
  it('засчитывает почти равный ход и не засчитывает слабый', () => {
    expect(judgeAttempt({ cp: 100 }, { cp: 70 }, 'w')).toBe('good');
    expect(judgeAttempt({ cp: 100 }, { cp: -100 }, 'w')).toBe('wrong');
    expect(judgeAttempt({ cp: -100 }, { cp: -80 }, 'b')).toBe('good');
  });
  it('вместо мата просто выигранная позиция: ход хороший, но мат остался', () => {
    expect(judgeAttempt({ mate: 1 }, { cp: 900 }, 'w')).toBe('weaker');
    expect(judgeAttempt({ mate: 1 }, { mate: 2 }, 'w')).toBe('good');
    expect(judgeAttempt({ mate: 1 }, { cp: 0 }, 'w')).toBe('wrong');
  });
});

describe('почти равные ходы на настоящем движке', () => {
  const start = parseGame('1. e4').startFen;
  const score = async (moves: string[]) => (await engine.search({ startFen: start, moves, nodes: NODES_DEEP })).score;

  it('в начале партии засчитываются e4, d4 и Nf3, а g4 нет', async () => {
    const best = await score([]);
    for (const move of ['e2e4', 'd2d4', 'g1f3']) expect(judgeAttempt(best, await score([move]), 'w')).toBe('good');
    expect(judgeAttempt(best, await score(['g2g4']), 'w')).toBe('wrong');
  });
});

describe('разбор партии целиком', () => {
  it('находит до трёх ошибок и объясняет их на двух языках', async () => {
    const game = parseGame(EXAMPLE_PGN);
    let last = 0;
    const analysis = await analyzeGame(engine, game, { onProgress: (d) => (last = d) });
    expect(last).toBe(game.moves.length + 1);
    expect(analysis.evals).toHaveLength(game.moves.length + 1);
    for (const color of ['w', 'b'] as const) {
      const mistakes = await findMistakes(engine, game, analysis, color);
      expect(mistakes.length).toBeLessThanOrEqual(3);
      for (const m of mistakes) {
        expect(m.move.color).toBe(color);
        expect(m.bestUci).not.toBe(m.move.uci);
        for (const dict of [ru, kk]) {
          const text = Object.values(dict.explain(m.explanation, { best: m.bestSan, reply: 'x' })).join(' ');
          expect(text).not.toMatch(/undefined|NaN|\[object/);
        }
      }
    }
    expect((await findMistakes(engine, game, analysis, 'w')).length).toBeGreaterThan(0);
  });

  it('отмена останавливает расчёт, и движок снова готов к работе', async () => {
    const game = parseGame('1. e4 e5 2. Nf3 Nc6');
    const abort = new AbortController();
    const run = analyzeGame(engine, game, { nodes: 50_000_000, signal: abort.signal });
    setTimeout(() => abort.abort(), 200);
    await expect(run).rejects.toBeInstanceOf(AnalysisCancelled);
    const again = await engine.search({ startFen: game.startFen, moves: [], nodes: 5_000 });
    expect(again.pv.length).toBeGreaterThan(0);
  });
});
