/**
 * РЕПЛИКИ ФИГУР. Все тексты здесь, больше нигде их нет.
 *
 * Как добавить свою: скопируй любой блок { ... }, поменяй четыре строки.
 *   text  — что говорит фигура, слово в слово
 *   side  — чья она: 'mine' (игрока) или 'rival' (соперника)
 *   piece — кто говорит: 'n' конь, 'b' слон, 'r' ладья, 'q' ферзь, 'k' король, 'p' пешка
 *           или 'victim' — та фигура, с которой случилась беда
 *   when  — когда это правда. Из чего можно собрать условие, написано
 *           в файле core/situation.ts, у каждого факта есть пояснение.
 *
 * ПОРЯДОК ВАЖЕН: сайт идёт сверху вниз и берёт первую подходящую реплику.
 * Более точная должна стоять выше более общей.
 */
import type { PieceSymbol } from 'chess.js';
import type { Situation } from './core/situation';

export interface Voice {
  text: string;
  side: 'mine' | 'rival';
  piece: PieceSymbol | 'victim';
  when: (s: Situation) => boolean;
}

export const VOICES: Voice[] = [
  // Из-за ошибки съели коня, как угодно: зевок, вилка, связка, размен. Важнее всех остальных
  {
    text: 'В Казахстане меня даже на доске съедают',
    side: 'mine',
    piece: 'n',
    when: (s) => s.lostPiece === 'n',
  },

  // Ферзя поставили под удар пешки. Важнее «Невыгодного размена», поэтому стоит выше
  {
    text: 'Под пешку. Красавчик, чё сказать',
    side: 'mine',
    piece: 'q',
    when: (s) =>
      ['undefended', 'attacked', 'badTrade'].includes(s.kind) && s.victim === 'q' && s.victimJustMoved && s.takenBy === 'p',
  },

  // Не взяли незащищённого коня, слона или ферзя соперника
  {
    text: 'Да, я не самый красивый. Но чтобы вот так...',
    side: 'rival',
    piece: 'victim',
    when: (s) => s.kind === 'missedCapture' && s.free && (s.victim === 'n' || s.victim === 'b' || s.victim === 'q'),
  },

  // Упустили мат
  {
    text: 'Слава богу, я против тебя играю',
    side: 'rival',
    piece: 'k',
    when: (s) => s.kind === 'missedMate',
  },

  // Мат по последней горизонтали, короля заперли свои пешки. Важнее общего «Подставился под мат»
  {
    text: 'Пацаны, я вас просил охранять, а не запирать',
    side: 'mine',
    piece: 'k',
    when: (s) => s.kind === 'backRank' && s.getsMated && s.lockedByOwnPawns,
  },

  // Подставился под мат
  {
    text: 'Ну ты атакуй, атакуй. Чё встал?',
    side: 'mine',
    piece: 'k',
    when: (s) => s.getsMated,
  },

  // Вилка на ферзя и ладью: ферзь ушёл, ладью забрали
  {
    text: 'Ладья, я за помощью! Не жди меня',
    side: 'mine',
    piece: 'q',
    when: (s) =>
      s.kind === 'fork' && s.byRival && s.targets.includes('q') && s.targets.includes('r') && s.queenLeftRookLost,
  },

  // Фигура связана с королём и из-за этого потеряна
  {
    text: 'Я бы свалил, но сзади начальство',
    side: 'mine',
    piece: 'victim',
    when: (s) => s.kind === 'pin' && s.byRival && s.behind === 'k' && s.pinnedPieceLost,
  },

  // Невыгодный размен
  {
    text: 'Ты меня на что поменял? На ЭТО?',
    side: 'mine',
    piece: 'victim',
    when: (s) => s.kind === 'badTrade',
  },

  // Игрок выигрывал, но вышел пат
  {
    text: 'Я вообще ничего не делал. Спасибо',
    side: 'rival',
    piece: 'k',
    when: (s) => s.kind === 'stalemate' && s.chancesBefore >= 80,
  },

  // Конь соперника отошёл и открыл нападение на коня, слона или ферзя
  {
    text: 'Я за конём следил! Кто ж знал, что он не один',
    side: 'mine',
    piece: 'victim',
    when: (s) =>
      s.kind === 'discovered' && s.byRival && s.opener === 'n' && (s.victim === 'n' || s.victim === 'b' || s.victim === 'q'),
  },
];
