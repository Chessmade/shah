import { cases, closeEngineAfterAll } from './diagnose';

closeEngineAfterAll();

cases('незащищённая фигура', [
  { name: 'конь пришёл под удар ферзя', fen: 'rnbqkbnr/ppp2ppp/3p4/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R w KQkq - 0 3', move: 'Ng5', is: { kind: 'undefended', target: { piece: 'n', square: 'g5' }, cause: 'movedThere' } },
  { name: 'ферзь ушёл от защиты коня', fen: '3q2k1/ppp2pp1/7p/8/3N4/7P/PPP2PP1/3Q2K1 w - - 0 1', move: 'Qe2', is: { kind: 'undefended', target: { piece: 'n', square: 'd4' }, cause: 'leftDefense' } },
  { name: 'НЕТ: конь остался под защитой', fen: '3q2k1/ppp2pp1/7p/8/3N4/7P/PPP2PP1/3Q2K1 w - - 0 1', move: 'Qd3', not: 'undefended' },
  { name: 'НЕТ: фигуру можно отбить', fen: '6k1/pp3pp1/3b3p/8/3P4/7P/PP3PP1/4R1K1 w - - 0 1', move: 'Re5', not: 'undefended' },
]);

cases('фигура под боем', [
  { name: 'ладья встала под слона', fen: '6k1/pp3pp1/3b3p/8/3P4/7P/PP3PP1/4R1K1 w - - 0 1', move: 'Re5', is: { kind: 'attacked', target: { piece: 'r', square: 'e5' }, attacker: { piece: 'b' }, cause: 'movedThere', cheaper: true } },
  { name: 'удар пешки по коню не замечен', fen: 'r1bqkb1r/pp3ppp/2np1n2/4p3/3NP3/2N1B3/PPP2PPP/R2QKB1R w KQkq - 0 7', move: 'a3', is: { kind: 'attacked', target: { piece: 'n', square: 'd4' }, attacker: { piece: 'p' }, cause: 'ignored' } },
  { name: 'НЕТ: равный размен коней', fen: 'r1bqkbnr/pp1ppppp/2n5/8/3NP3/8/PPP2PPP/RNBQKB1R w KQkq - 1 5', move: 'Nc3', not: 'attacked' },
  { name: 'НЕТ: конь ушёл из-под удара', fen: 'r1bqkb1r/pp3ppp/2np1n2/4p3/3NP3/2N1B3/PPP2PPP/R2QKB1R w KQkq - 0 7', move: 'Nf3', not: 'attacked' },
]);

cases('упущенное взятие', [
  { name: 'ферзь стоял под боем', fen: '4k3/ppp2ppp/8/3q4/4N3/2N5/PPP2PPP/4K3 w - - 0 1', move: 'a3', is: { kind: 'missedCapture', target: { piece: 'q', square: 'd5' }, free: true } },
  { name: 'конь стоял без защиты', fen: '6k1/pp3pp1/7p/3n4/8/7P/PP3PP1/3R2K1 w - - 0 1', move: 'a3', is: { kind: 'missedCapture', target: { piece: 'n', square: 'd5' }, by: { piece: 'r' } } },
  { name: 'НЕТ: конь защищён', fen: '3r2k1/pp3pp1/7p/3n4/8/7P/PP3PP1/3R2K1 w - - 0 1', move: 'a3', not: 'missedCapture' },
  { name: 'НЕТ: фигура взята', fen: '6k1/pp3pp1/7p/3n4/8/7P/PP3PP1/3R2K1 w - - 0 1', move: 'Rxd5', not: 'missedCapture' },
]);
