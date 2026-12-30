/** Выбор языка. Сами тексты лежат в ru.ts и kk.ts. */
import kk from './kk';
import ru, { type Dict } from './ru';

export type Lang = 'ru' | 'kk';
export type { Dict };

const DICTS: Record<Lang, Dict> = { ru, kk };
export const LANGS: { code: Lang; short: string; name: string }[] = [
  { code: 'ru', short: 'Рус', name: ru.languageName },
  { code: 'kk', short: 'Қаз', name: kk.languageName },
];

let lang: Lang = 'ru';

export function detectLang(): Lang {
  const saved = localStorage.getItem('shah.lang');
  if (saved === 'ru' || saved === 'kk') return saved;
  return navigator.language.toLowerCase().startsWith('kk') ? 'kk' : 'ru';
}

export function setLang(next: Lang): void {
  lang = next;
  localStorage.setItem('shah.lang', next);
  document.documentElement.lang = next;
  document.title = DICTS[next].pageTitle;
}

export const currentLang = (): Lang => lang;
export const t = (): Dict => DICTS[lang];
