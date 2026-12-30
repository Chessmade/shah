import { cases, closeEngineAfterAll } from './diagnose';

closeEngineAfterAll();

cases('связка', [
  { name: 'конь закрылся от шаха и попал под пешку', fen: '4k3/pp3ppp/2np4/8/8/8/PP3PPP/4R1K1 b - - 0 1', move: 'Ne5', is: { kind: 'pin', role: 'allowed', pinned: { piece: 'n', square: 'e5' }, behind: { piece: 'k' } } },
  { name: 'защитник связан и не может отбить', fen: '4r1k1/pp3ppp/5n2/8/8/4NB2/PP3PPP/4K2R w K - 0 1', move: 'Bd5', is: { kind: 'pin', role: 'allowed', pinned: { piece: 'n', square: 'e3' }, guarded: { piece: 'b', square: 'd5' } } },
  { name: 'своя связка не использована', fen: '4k3/pp3ppp/3p4/4n3/8/8/PP3PPP/4R1K1 w - - 0 1', move: 'a3', is: { kind: 'pin', role: 'missed', pinned: { piece: 'n', square: 'e5' } } },
  { name: 'НЕТ: защитник не связан', fen: '4r1k1/pp3ppp/5n2/8/8/4NB2/PP3PPP/5K1R w - - 0 1', move: 'Bd5', not: 'pin' },
  { name: 'НЕТ: связка есть, но ошибка в другом', fen: 'r2qkbnr/ppp2ppp/2np4/4p3/4P1b1/3P1N2/PPP2PPP/RNBQKB1R w KQkq - 1 5', move: 'Bf4', not: 'pin' },
]);
