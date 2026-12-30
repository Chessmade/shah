import { describe, expect, it } from 'vitest';
import { ParseError, parseGame } from '../src/core/game';
import { EXAMPLE_PGN } from '../src/example';
import kk from '../src/i18n/kk';
import ru from '../src/i18n/ru';

const sans = (text: string) => parseGame(text).moves.map((m) => m.san);
const fail = (text: string): ParseError => {
  try {
    parseGame(text);
  } catch (e) {
    if (e instanceof ParseError) return e;
    throw e;
  }
  throw new Error('ошибка не найдена');
};

describe('чтение партии', () => {
  it('PGN с заголовками, комментариями, вариантами и оценками', () => {
    const game = parseGame(`[White "А"]\n[Black "Б"]\n\n1. e4 {[%clk 0:05:00] хорошо} e5 $1 2. Nf3! (2. f4 exf4 (2... d5)) 2... Nc6 ; конец строки\n3. Bb5 a6 1/2-1/2`);
    expect(game.headers.White).toBe('А');
    expect(game.moves.map((m) => m.san)).toEqual(['e4', 'e5', 'Nf3', 'Nc6', 'Bb5', 'a6']);
  });
  it('номера ходов слитно, отдельно и без номеров', () => {
    const want = ['e4', 'e5', 'Nf3', 'Nc6'];
    expect(sans('1.e4 e5 2.Nf3 Nc6')).toEqual(want);
    expect(sans('1. e4 1... e5 2. Nf3 2…Nc6')).toEqual(want);
    expect(sans('e4 e5 Nf3 Nc6')).toEqual(want);
  });
  it('русские буквы, полная запись и рокировка нулями', () => {
    expect(sans('1. е4 е5 2. Кf3 Кс6 3. Сс4 Сс5 4. 0-0')).toEqual(['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Bc5', 'O-O']);
    expect(sans('e2-e4 e7e5 Ng1-f3 b8c6')).toEqual(['e4', 'e5', 'Nf3', 'Nc6']);
    expect(sans('1. e4 e5 2. Крe2')).toEqual(['e4', 'e5', 'Ke2']);
  });
  it('превращение: без указания фигуры ставится ферзь', () => {
    const start = '[FEN "8/P6k/8/8/8/8/8/K7 w - - 0 1"]\n\n';
    expect(sans(`${start}1. a8`)).toEqual(['a8=Q']);
    expect(sans(`${start}1. a8=N`)).toEqual(['a8=N']);
  });
  it('из нескольких партий берёт первую и говорит об этом', () => {
    const game = parseGame('[White "A"]\n\n1. e4 e5 1-0\n\n[White "B"]\n\n1. d4 d5 0-1');
    expect(game.moves.map((m) => m.san)).toEqual(['e4', 'e5']);
    expect(game.tookFirstOfMany).toBe(true);
  });
  it('пример на сайте читается целиком и кончается матом', () => {
    const { moves } = parseGame(EXAMPLE_PGN);
    expect(moves[moves.length - 1].san).toBe('Qxh2#');
  });
});

describe('ошибки в записи', () => {
  it.each([
    ['   ', 'empty'],
    ['[White "A"]\n\n*', 'noMoves'],
    ['1. e4 {комментарий без конца', 'unclosedComment'],
    ['[FEN "мусор"]\n\n1. e4', 'badStartPosition'],
    ['привет', 'notAMove'],
    ['1. e4 e5 2. Ke3', 'illegalMove'],
    ['1. f3 e5 2. g4 Qh4# 3. a3', 'gameAlreadyOver'],
  ])('%j: %s', (text, code) => expect(fail(text).code).toBe(code));

  it('называет номер хода и сторону', () => {
    const e = fail('1. e4 e5 2. Nf3 Nf3');
    expect(e.details).toMatchObject({ moveNo: 2, color: 'b', token: 'Nf3' });
    expect(ru.parseError(e)).toContain('ход 2 чёрных');
    expect(kk.parseError(e)).toContain('2-жүрісі');
  });
  it('при неоднозначном ходе предлагает варианты', () => {
    const e = fail('1. Nf3 d5 2. d3 d4 3. Nd2');
    expect(e.code).toBe('ambiguousMove');
    expect(e.details.options?.sort()).toEqual(['Nbd2', 'Nfd2']);
  });
});
