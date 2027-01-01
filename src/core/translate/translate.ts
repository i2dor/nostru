import { TOKENS } from '../events/text';
import { languageOf } from './languages';

// Chrome's own translator. It works on the computer: the text goes nowhere. Chrome downloads a language when it is first needed.
interface Pair { sourceLanguage: string; targetLanguage: string }
interface Translator { translate(text: string): Promise<string>; destroy(): void }
interface Monitor { addEventListener(type: 'downloadprogress', listener: (e: { loaded: number }) => void): void }
interface TranslatorApi {
  availability(pair: Pair): Promise<'unavailable' | 'downloadable' | 'downloading' | 'available'>;
  create(pair: Pair & { monitor?: (m: Monitor) => void }): Promise<Translator>;
}

const api = () => (globalThis as { Translator?: TranslatorApi }).Translator;
export const canTranslate = () => api() !== undefined;

// Ready: its languages are here. Otherwise Chrome downloads them, and for that it wants a click of the user
const ready = new Set<string>();
const waiting = new Map<string, Set<() => void>>();

function nowReady(key: string) {
  if (ready.has(key)) return;
  ready.add(key);
  for (const tell of waiting.get(key) ?? []) tell();
  waiting.delete(key);
}

// Calls back when a pair can be translated without a click, at once if it already can
export function whenReady(from: string, to: string, tell: () => void): () => void {
  const key = `${from} ${to}`;
  if (ready.has(key)) { tell(); return () => {}; }
  const all = waiting.get(key) ?? new Set();
  waiting.set(key, all.add(tell));
  return () => { all.delete(tell); };
}

const pairs = new Map<string, Promise<boolean>>();
export function knowsPair(from: string, to: string): Promise<boolean> {
  const key = `${from} ${to}`;
  let known = pairs.get(key);
  if (!known) {
    known = api()?.availability({ sourceLanguage: from, targetLanguage: to }).then(a => {
      if (a === 'available') nowReady(key);
      return a !== 'unavailable';
    }, () => false) ?? Promise.resolve(false);
    pairs.set(key, known);
  }
  return known;
}

// Only the words: links, names and hashtags are the same in every language
const wordsIn = (text: string) => text.replace(TOKENS, ' ').trim();
const lettersIn = (text: string) => text.match(/\p{L}/gu)?.length ?? 0;

const FEWEST_LETTERS = 12; // below this a guess is worth little
const MOSTLY = 60; // percent of the text
const FOR_A_GUESS = 2000;

export async function languageOfText(text: string): Promise<string | null> {
  const words = wordsIn(text.slice(0, FOR_A_GUESS));
  if (lettersIn(words) < (/[\p{sc=Han}\p{sc=Hiragana}\p{sc=Katakana}\p{sc=Hangul}]/u.test(words) ? 4 : FEWEST_LETTERS)) return null;
  const { isReliable, languages } = await chrome.i18n.detectLanguage(words);
  const [first] = [...languages].sort((a, b) => b.percentage - a.percentage);
  return isReliable && first && first.percentage >= MOSTLY ? languageOf(first.language) : null;
}

const MOST_OPEN = 4; // each takes memory
const open = new Map<string, Promise<Translator>>();

// Call it at once after a click: Chrome wants one before it downloads a language
function translatorFor(from: string, to: string, onDownload: (part: number) => void): Promise<Translator> {
  const key = `${from} ${to}`;
  const known = open.get(key);
  if (known) return known;
  const chromes = api();
  if (!chromes) return Promise.reject(new Error('no translator'));
  const made = chromes.create({ sourceLanguage: from, targetLanguage: to, monitor: m => m.addEventListener('downloadprogress', e => onDownload(e.loaded)) });
  open.set(key, made);
  made.then(() => nowReady(key), () => open.delete(key));
  return made;
}

// One that still works for another post must not be closed under it
const working = new Map<string, number>();
function closeOthers(key: string) {
  for (const [other, translator] of open) {
    if (open.size <= MOST_OPEN) return;
    if (other === key || working.get(other)) continue;
    open.delete(other);
    void translator.then(t => t.destroy(), () => {});
  }
}

const LONGEST = 20000;

// Line by line, and around what must stay as it is: links, names, hashtags, invoices
export async function translateAround(text: string, translate: (words: string) => Promise<string>): Promise<string> {
  const rest = text.slice(LONGEST);
  const pieces: string[] = [];
  let last = 0;
  const words = async (part: string) => {
    for (const line of part.split(/(\n+)/)) {
      const clean = line.trim();
      if (lettersIn(clean) === 0) { pieces.push(line); continue; }
      const at = line.indexOf(clean);
      const after = clean.length + at;
      const result = (await translate(clean)).trim();
      // With the spaces around it. Where there were none, such as in #Nostr's, the words must not grow onto the hashtag.
      const touches = /[\p{L}\p{N}_-]$/u.test(pieces.at(-1) ?? '') && /^[\p{L}\p{N}]/u.test(result);
      pieces.push(line.slice(0, at) || (touches ? ' ' : ''), result, line.slice(after));
    }
  };
  for (const token of text.slice(0, LONGEST).matchAll(TOKENS)) {
    await words(text.slice(last, token.index));
    pieces.push(token[0]);
    last = token.index + token[0].length;
  }
  await words(text.slice(last, LONGEST));
  return pieces.join('') + rest;
}

const KEPT = 200;
const done = new Map<string, { from: string; text: string }>();
export const translatedBefore = (text: string, to: string) => done.get(`${to} ${text}`);

export async function translatePost(text: string, from: string, to: string, onDownload: (part: number) => void): Promise<string> {
  const known = translatedBefore(text, to);
  if (known) return known.text;
  const key = `${from} ${to}`;
  const opening = translatorFor(from, to, onDownload);
  working.set(key, (working.get(key) ?? 0) + 1);
  try {
    const translator = await opening;
    const result = await translateAround(text, words => translator.translate(words));
    done.set(`${to} ${text}`, { from, text: result });
    if (done.size > KEPT) done.delete(done.keys().next().value!);
    return result;
  } finally {
    working.set(key, working.get(key)! - 1);
    closeOthers(key);
  }
}
