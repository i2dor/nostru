import { hasMedia, isMediaKind, warningOf } from '../events/media';
import { POLL_KIND } from '../events/poll';
import { answeredIds } from '../events/tree';
import { HIGHLIGHT_KIND } from '../pages/highlights';
import { isAhead } from '../time';

// What the user wants to see in the feeds, on this computer, whichever account is open.
// Whoever is looked at on purpose, on a profile, in a talk or in a search, is shown whole.

export const SENSITIVE = ['cover', 'hide', 'show'] as const;
export type Sensitive = (typeof SENSITIVE)[number];
export const SORTS = ['posts', 'media', 'answers', 'reposts', 'polls', 'highlights', 'articles'] as const;
export type Sort = (typeof SORTS)[number];

export interface FeedRules {
  sensitive: Sensitive; // posts marked as not safe for work: behind a click, left out, or like any other
  words: string[];      // a word, a phrase or a #hashtag that hides a post; politic* takes every ending
  off: Sort[];          // what Following and Global leave out
}

export const NO_RULES: FeedRules = { sensitive: 'cover', words: [], off: [] };
const MAX_WORDS = 300;
const MAX_LENGTH = 60;

export interface Judged { id?: string; pubkey: string; kind?: number; created_at?: number; content: string; tags: string[][] }

// Without accents and capitals, so that "Știri" is found by "stiri"
const plain = (text: string) => text.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase();

// As it is kept in the list. Empty when nothing is left to look for.
export function readWord(typed: string): string {
  const word = typed.trim().replace(/\s+/g, ' ').slice(0, MAX_LENGTH).toLowerCase();
  if (word.startsWith('#')) {
    const tag = word.replace(/^#+/, '').split(' ')[0];
    return /[\p{L}\p{N}]/u.test(tag) ? `#${tag}` : '';
  }
  return /[\p{L}\p{N}\p{S}]/u.test(word.replace(/\*/g, '')) ? word : '';
}

export function readRules(raw: unknown): FeedRules {
  const given = (typeof raw === 'object' && raw !== null ? raw : {}) as Record<string, unknown>;
  const words = (Array.isArray(given.words) ? given.words : []).flatMap(w => (typeof w === 'string' && readWord(w)) || []);
  return {
    sensitive: SENSITIVE.find(s => s === given.sensitive) ?? NO_RULES.sensitive,
    words: Array.from(new Set(words)).slice(0, MAX_WORDS),
    off: SORTS.filter(s => Array.isArray(given.off) && given.off.includes(s)),
  };
}

const escaped = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const NO_SPACES = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Thai}]/u; // written without spaces between words

function pattern(word: string): string {
  const open = word.endsWith('*');
  const bare = plain(word).replace(/^#/, '').replace(/\*+$/, '');
  if (NO_SPACES.test(bare)) return (word.startsWith('#') ? '#' : '') + escaped(bare);
  const before = word.startsWith('#') ? '(?<![\\p{L}\\p{N}_/])#' : '(?<![\\p{L}\\p{N}])';
  return `${before}${escaped(bare).replace(/ /g, '\\s+')}${open ? '' : '(?![\\p{L}\\p{N}])'}`;
}

const TITLES = ['title', 'summary', 'subject', 'name', 'content-warning', 'comment'];

// Everything of a post that can be read, its hashtags included. Mentions of people are codes, not words.
function wordsOf(event: Judged): string {
  const tags = event.tags.flatMap(([name, value, label]) => (name === 'option' && label ? label : name === 't' && value ? `#${value.replace(/^#/, '')}` : TITLES.includes(name) && value ? value : []));
  return plain([event.content.replace(/nostr:[a-z0-9]+/gi, ' '), ...tags].join('\n'));
}

// One test for the whole list, since it runs over every post of the feed
export function wordTest(words: string[]): (event: Judged) => boolean {
  if (words.length === 0) return () => false;
  const any = new RegExp(words.map(pattern).join('|'), 'u');
  return event => any.test(wordsOf(event));
}

export function sortOf(event: Judged): Sort {
  if (event.kind === 6 || event.kind === 16) return 'reposts';
  if (event.kind === 30023) return 'articles';
  if (event.kind === HIGHLIGHT_KIND) return 'highlights';
  if (event.kind === POLL_KIND) return 'polls';
  if (isMediaKind(event.kind)) return 'media';
  if (answeredIds({ ...event, id: event.id ?? '' }).length > 0) return 'answers';
  return hasMedia(event) ? 'media' : 'posts';
}

// The post inside a repost (NIP-18), when the repost carries it
export function repostedIn(event: Judged): Judged | null {
  if (event.kind !== 6 && event.kind !== 16) return null;
  try {
    const post = JSON.parse(event.content) as Partial<Judged> | null;
    if (typeof post?.pubkey !== 'string' || typeof post.content !== 'string' || !Array.isArray(post.tags)) return null;
    return { id: typeof post.id === 'string' ? post.id : undefined, pubkey: post.pubkey, kind: post.kind, content: post.content, tags: post.tags.filter(t => Array.isArray(t) && t.length > 0 && t.every(word => typeof word === 'string')) };
  } catch {
    return null;
  }
}

// Whether a feed leaves a post out. What the user posted or reposted always stays.
// sorts: the kinds of posts that are switched off count too, as in Following and Global
export function hiddenBy(rules: FeedRules, me: string, away: (pubkey: string) => boolean, sorts: boolean): (event: Judged) => boolean {
  const hasWord = wordTest(rules.words);
  return event => {
    if (event.pubkey === me) return false;
    if (isAhead(event.created_at)) return true;
    if (away(event.pubkey) || (sorts && rules.off.length > 0 && rules.off.includes(sortOf(event)))) return true;
    const post = event.kind === 6 || event.kind === 16 ? repostedIn(event) : event;
    if (!post || post.pubkey === me) return false;
    return away(post.pubkey) || hasWord(post) || (rules.sensitive === 'hide' && warningOf(post.tags, post.content) !== null);
  };
}
