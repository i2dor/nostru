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
export const lettersIn = (text: string) => text.match(/\p{L}/gu)?.length ?? 0;

const FEWEST_LETTERS = 12; // below this one text alone says little
const MOSTLY = 60; // percent of the text
const FOR_A_GUESS = 2000;

// The language of a text. One that is too short to tell, such as Hola!, counts as what its author mostly writes.
export async function languageOfText(text: string, author?: string): Promise<string | null> {
  const words = wordsIn(text.slice(0, FOR_A_GUESS));
  const letters = lettersIn(words);
  if (letters < 2) return null;
  const sure = await sureLanguage(words);
  if (sure) return sure;
  const heard = letters < 4 ? null : await detect(words);
  if (heard && heard.confidence >= 0.8) return heard.language;
  return usualOf(author) ?? (heard && heard.confidence >= 0.6 ? heard.language : null);
}

async function sureLanguage(words: string): Promise<string | null> {
  if (lettersIn(words) < (/[\p{sc=Han}\p{sc=Hiragana}\p{sc=Katakana}\p{sc=Hangul}]/u.test(words) ? 4 : FEWEST_LETTERS)) return null;
  const { isReliable, languages } = await chrome.i18n.detectLanguage(words);
  const [first] = [...languages].sort((a, b) => b.percentage - a.percentage);
  return isReliable && first && first.percentage >= MOSTLY ? languageOf(first.language) : null;
}

// Chrome's newer detector does better with a few words. It too may have to be downloaded, and for that it wants a click.
interface Detector { detect(text: string): Promise<{ detectedLanguage: string; confidence: number }[]> }
interface DetectorApi { availability(): Promise<string>; create(): Promise<Detector> }
const detectors = () => (globalThis as { LanguageDetector?: DetectorApi }).LanguageDetector;
let detector: Promise<Detector | null> | null = null;

function openDetector(): Promise<Detector | null> {
  detector ??= (async () => (await detectors()?.availability()) === 'available' ? detectors()!.create() : null)().catch(() => null);
  return detector;
}

// Call it after a click
function fetchDetector() {
  void openDetector().then(now => { if (!now) void detectors()?.create().then(made => { detector = Promise.resolve(made); }, () => { /* at the next click */ }); });
}

async function detect(words: string): Promise<{ language: string; confidence: number } | null> {
  const [first] = await (await openDetector())?.detect(words).catch(() => []) ?? [];
  const language = first && languageOf(first.detectedLanguage);
  return language ? { language, confidence: first.confidence } : null;
}

// What somebody mostly writes, from all of theirs that came by
interface Author { texts: Set<string>; length: number; language: string | null; tells: Set<() => void> }
const authors = new Map<string, Author>();
const MOST_AUTHORS = 1000;

function authorOf(pubkey: string): Author {
  let author = authors.get(pubkey);
  if (!author) {
    author = { texts: new Set(), length: 0, language: null, tells: new Set() };
    authors.set(pubkey, author);
    if (authors.size > MOST_AUTHORS) for (const [other, { tells }] of authors) if (tells.size === 0 && other !== pubkey) { authors.delete(other); break; }
  }
  return author;
}

const usualOf = (pubkey?: string) => (pubkey ? authors.get(pubkey)?.language ?? null : null);

export async function hear(pubkey: string, text: string): Promise<void> {
  const author = authorOf(pubkey);
  const words = wordsIn(text.slice(0, FOR_A_GUESS)).slice(0, FOR_A_GUESS / 4); // a long one must not outweigh the others
  if (!words || author.length > FOR_A_GUESS || author.texts.has(words)) return;
  author.texts.add(words);
  author.length += words.length;
  const language = await sureLanguage([...author.texts].join('\n')).catch(() => null);
  if (!language || language === author.language) return;
  author.language = language;
  for (const tell of author.tells) tell();
}

// Calls back each time that more is known about them
export function onUsual(pubkey: string, tell: () => void): () => void {
  const { tells } = authorOf(pubkey);
  tells.add(tell);
  return () => { tells.delete(tell); };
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
  fetchDetector();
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

// Chrome refuses some sentences. The others of the same line are worth having, and that one stays as it was.
async function bySentence(text: string, from: string, translate: (words: string) => Promise<string>, failure: unknown): Promise<string> {
  const sentences = [...new Intl.Segmenter(from, { granularity: 'sentence' }).segment(text)].map(s => s.segment);
  if (sentences.length < 2) throw failure;
  let done = 0;
  const pieces: string[] = [];
  for (const sentence of sentences) {
    const clean = sentence.trim();
    const result = clean && await translate(clean).then(words => { done++; return words.trim(); }, () => clean);
    pieces.push(sentence.replace(clean, () => result));
  }
  if (done === 0) throw failure;
  return pieces.join('');
}

const KEPT = 200;
const done = new Map<string, { from: string; text: string }>();
export const translatedBefore = (text: string, to: string) => done.get(`${to} ${text}`);
// Private messages are among them, so they go when the account is locked
export function forgetTranslations() {
  done.clear();
  for (const author of authors.values()) { author.texts.clear(); author.length = 0; } // what was learned from them stays
}

// Gives the work something that translates a few words, and a new translator when the old one is gone
async function withTranslator(from: string, to: string, onDownload: (part: number) => void, work: (say: (words: string) => Promise<string>) => Promise<string>): Promise<string> {
  const key = `${from} ${to}`;
  let opening = translatorFor(from, to, onDownload);
  let renewed = false;
  // After a while, or when the computer slept, Chrome can end a translator, and then it fails for ever: take a new one, once
  const say = async (words: string): Promise<string> => {
    try {
      return await (await opening).translate(words);
    } catch (failure) {
      if (!renewed) {
        renewed = true;
        if (open.get(key) === opening) open.delete(key);
        opening = translatorFor(from, to, onDownload);
        return say(words);
      }
      return bySentence(words, from, async part => (await opening).translate(part), failure);
    }
  };
  working.set(key, (working.get(key) ?? 0) + 1);
  try {
    await opening;
    return await work(say);
  } finally {
    working.set(key, working.get(key)! - 1);
    closeOthers(key);
  }
}

export type Translate = (text: string, from: string, to: string, onDownload: (part: number) => void, onPart?: (part: number) => void) => Promise<string>;

export const remembered = (how: (text: string, say: (words: string) => Promise<string>, onPart?: (part: number) => void) => Promise<string>): Translate => async (text, from, to, onDownload, onPart) => {
  const known = translatedBefore(text, to);
  if (known) return known.text;
  const result = await withTranslator(from, to, onDownload, say => how(text, say, onPart));
  done.set(`${to} ${text}`, { from, text: result });
  if (done.size > KEPT) done.delete(done.keys().next().value!);
  return result;
};

export const translatePost: Translate = remembered(translateAround);
