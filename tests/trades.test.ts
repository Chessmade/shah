import { cases, closeEngineAfterAll } from './diagnose';

closeEngineAfterAll();

cases('невыгодный размен', [
  { name: 'конь за пешку', fen: 'r1bqkbnr/pppp1ppp/2n5/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R w KQkq - 2 3', move: 'Nxe5', is: { kind: 'badTrade', gave: { piece: 'n' }, got: { piece: 'p' } } },
  { name: 'ладья за коня', fen: '3r2k1/pp3pp1/2n4p/8/8/7P/PP3PP1/2R3K1 w - - 0 1', move: 'Rxc6', is: { kind: 'badTrade', gave: { piece: 'r' }, got: { piece: 'n' } } },
  { name: 'НЕТ: слон за коня', fen: 'r1bqkbnr/1ppp1ppp/p1n5/4p3/B3P3/5N2/PPPP1PPP/RNBQK2R w KQkq - 0 4', move: 'Bxc6', not: 'badTrade' },
  { name: 'НЕТ: взятие без ответа', fen: '6k1/pp3pp1/7p/3n4/8/7P/PP3PP1/3R2K1 w - - 0 1', move: 'Rxd5', not: 'badTrade' },
]);
