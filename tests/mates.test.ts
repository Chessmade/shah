import { cases, closeEngineAfterAll } from './diagnose';

closeEngineAfterAll();

cases('пропущенный мат', [
  { name: 'мат ладьёй в один ход', fen: '6k1/5ppp/8/8/8/8/5PPP/3R2K1 w - - 0 1', move: 'Kf1', is: { kind: 'missedMate', mateIn: 1 } },
  { name: 'детский мат не поставлен', fen: 'r1bqkb1r/pppp1ppp/2n2n2/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR w KQkq - 4 4', move: 'Nf3', is: { kind: 'missedMate', mateIn: 1 } },
  { name: 'НЕТ: мат остался, только на ход дольше', fen: '7k/8/5K2/8/8/8/8/6Q1 w - - 0 1', move: 'Qa1', not: 'missedMate' },
  { name: 'НЕТ: мата в позиции не было', fen: 'rnbqkbnr/ppp2ppp/3p4/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R w KQkq - 0 3', move: 'Ng5', not: 'missedMate' },
]);

cases('подставленный мат', [
  { name: 'дурацкий мат', fen: 'rnbqkbnr/pppp1ppp/8/4p3/8/5P2/PPPPP1PP/RNBQKBNR w KQkq - 0 2', move: 'g4', is: { kind: 'allowedMate', mateIn: 1 } },
  { name: 'детский мат', fen: 'r1bqkbnr/pppp1ppp/2n5/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR b KQkq - 3 3', move: 'Nf6', is: { kind: 'allowedMate', mateIn: 1 } },
  { name: 'НЕТ: угроза мата отражена', fen: 'r1bqkbnr/pppp1ppp/2n5/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR b KQkq - 3 3', move: 'g6', not: 'allowedMate' },
  { name: 'НЕТ: мат был неизбежен и раньше', fen: '7k/8/5K2/8/8/8/8/Q7 b - - 0 1', move: 'Kg8', not: 'allowedMate' },
]);

cases('пат вместо победы', [
  { name: 'ферзь отнял последнее поле', fen: '7k/8/6K1/8/8/8/8/5Q2 w - - 0 1', move: 'Qf7', is: { kind: 'stalemate' } },
  { name: 'пат в углу a8', fen: 'k7/8/1K6/8/8/8/8/2Q5 w - - 0 1', move: 'Qc7', is: { kind: 'stalemate' } },
  { name: 'НЕТ: у соперника остался ход', fen: '7k/8/6K1/8/8/8/8/5Q2 w - - 0 1', move: 'Qf6', not: 'stalemate' },
]);
