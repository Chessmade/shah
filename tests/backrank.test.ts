import { cases, closeEngineAfterAll } from './diagnose';

closeEngineAfterAll();

cases('слабость последней горизонтали', [
  { name: 'ладья ушла, мат на первой горизонтали', fen: '3r2k1/5ppp/8/8/8/8/5PPP/1R4K1 w - - 0 1', move: 'Rb7', is: { kind: 'backRank', mateIn: 1 } },
  { name: 'то же за чёрных', fen: '1r4k1/5ppp/8/8/8/8/5PPP/3R2K1 b - - 0 1', move: 'Rb2', is: { kind: 'backRank', mateIn: 1 } },
  { name: 'коня нельзя отбить из-за мата', fen: '2rr2k1/pp3ppp/8/8/8/1N6/PP3PPP/3R2K1 w - - 0 1', move: 'Nd4', is: { kind: 'backRank', lost: { piece: 'n', square: 'd4' } } },
  { name: 'НЕТ: у короля есть форточка', fen: '3r2k1/5ppp/8/8/8/7P/5PP1/1R4K1 w - - 0 1', move: 'Rb7', not: 'backRank' },
  { name: 'НЕТ: с форточкой коня можно отбить', fen: '2rr2k1/pp3ppp/8/8/8/1N5P/PP3PP1/3R2K1 w - - 0 1', move: 'Nd4', not: 'backRank' },
  { name: 'НЕТ: мат ферзём рядом с королём', fen: 'r1bqkbnr/pppp1ppp/2n5/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR b KQkq - 3 3', move: 'Nf6', not: 'backRank' },
]);
