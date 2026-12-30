/** Объяснение не должно зависеть от того, чью сторону разобрали первой. */
import type { Color } from 'chess.js';
import { describe, expect, it } from 'vitest';
import { analyzeSide, type Mistake } from '../src/core/analyze';
import { parseGame } from '../src/core/game';
import { EXAMPLE_PGN } from '../src/example';
import { nodeEngine } from './node-engine';

const game = parseGame(EXAMPLE_PGN);

/** Одним движком подряд, как на сайте, когда человек переключает сторону. */
async function run(order: Color[]): Promise<Partial<Record<Color, Mistake[]>>> {
  const engine = nodeEngine();
  try {
    const out: Partial<Record<Color, Mistake[]>> = {};
    for (const color of order) out[color] = (await analyzeSide(engine, game, color)).mistakes;
    return out;
  } finally {
    engine.close();
  }
}

describe('порядок разбора сторон', () => {
  it('ничего не меняет: ни ходы, ни линии, ни объяснения', async () => {
    const [whiteFirst, blackFirst] = await Promise.all([run(['w', 'b']), run(['b', 'w'])]);
    expect(blackFirst).toEqual(whiteFirst);
    // На этом ходе объяснение раньше портилось, если сначала разбирали чёрных.
    const rookLeft = blackFirst.w!.find((m) => m.move.san === 'Nxd5')!;
    expect(rookLeft.explanation).toMatchObject({ kind: 'undefended', target: { piece: 'r', square: 'd4' } });
  });
});
