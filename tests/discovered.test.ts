import { cases, closeEngineAfterAll } from './diagnose';

closeEngineAfterAll();

cases('вскрытое нападение', [
  { name: 'слон с шахом открывает ферзя', fen: 'r1b1kbnr/pp3ppp/1q2p3/3pP3/3N4/3B4/PP3PPP/RNBQK2R b KQkq - 0 8', move: 'Qxd4', is: { kind: 'discovered', role: 'allowed', target: { piece: 'q', square: 'd4' }, slider: { piece: 'q', square: 'd1' } } },
  { name: 'конь с вскрытым шахом бьёт ладью', fen: '4k3/pp3ppp/8/3rN3/8/8/PP3PPP/4R1K1 b - - 0 1', move: 'Ra5', is: { kind: 'discovered', role: 'allowed', mover: { piece: 'n' }, slider: { piece: 'r', square: 'e1' }, target: { piece: 'k' } } },
  { name: 'свой вскрытый шах упущен', fen: '4k3/pp3ppp/8/r3N3/8/8/PP3PPP/4R1K1 w - - 0 1', move: 'Kf1', is: { kind: 'discovered', role: 'missed', mover: { piece: 'n' }, slider: { piece: 'r', square: 'e1' }, target: { piece: 'k' } } },
  { name: 'НЕТ: линия открылась, но цели на ней нет', fen: '6k1/pp3ppp/8/3rN3/8/8/PP3PPP/4R1K1 b - - 0 1', move: 'Ra5', not: 'discovered' },
  { name: 'НЕТ: конь ставит обычную вилку', fen: 'r3k2r/pp3ppp/8/1N6/8/8/PP3PPP/R3K2R b KQkq - 0 1', move: 'h6', not: 'discovered' },
]);
