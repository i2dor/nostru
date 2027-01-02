import { sha256 } from '@noble/hashes/sha2.js';
import { bytesToHex } from '@noble/hashes/utils.js';
import type { NostrEvent } from 'nostr-tools';
import type { Clip } from '../clip/clip';
import { ARTICLE_KIND, nameFor, textOf, topicsIn } from '../events/longform';
import { POLL_KIND, type NewPoll } from '../events/poll';
import { HIGHLIGHT_KIND } from '../pages/highlights';
import type { ArticleDraft } from '../store/articles';
import type { Draft, DraftPicture } from '../store/drafts';
import type { Versions } from '../store/sharedDrafts';

// Drafts as they lie on relays (NIP-37): an event that is not signed yet, encrypted by the user for the user. Other apps
// can read the words. What only Nostru knows stands beside the event and not in its tags, so that no app ever publishes it.
export const DRAFT_KIND = 31234;
export const SHOWN_DRAFTS = [1, POLL_KIND, HIGHLIGHT_KIND, ARTICLE_KIND]; // the kinds that have a place in Nostru

export type Shared = { post: Draft } | { article: ArticleDraft };
interface Inner { kind: number; created_at: number; content: string; tags: string[][]; nostru?: Record<string, unknown> }

// Without what opens the bytes: those stay on the computer where the picture was added
const named = (pictures: DraftPicture[] = []) => pictures.map(({ name, alt, type, width, height, hash }) => ({ name, alt, type, width, height, hash }));
const quoted = ({ id, pubkey, kind, created_at, tags, content, sig }: NostrEvent): NostrEvent => ({ id, pubkey, kind, created_at, tags, content, sig });

function postInner(draft: Draft): Inner {
  const { text, quote, clip, asMark, poll, source } = draft;
  const words = clip && { page: clip.page, title: clip.title || undefined, text: clip.text || undefined, context: clip.context || undefined };
  const nostru = {
    text, pictures: named(draft.pictures), ...(quote ? { quote: quoted(quote) } : {}), ...(words ? { clip: words, asMark: !!asMark } : {}),
    ...(poll ? { poll } : {}), ...(source ? { source } : {}),
  };
  const about = { created_at: draft.at, nostru };
  if (asMark && clip?.text) return { ...about, kind: HIGHLIGHT_KIND, content: clip.text, tags: [['r', clip.page], ...(text.trim() ? [['comment', text]] : [])] };
  if (poll) return { ...about, kind: POLL_KIND, content: text, tags: poll.answers.filter(a => a.trim()).map((answer, i) => ['option', String(i + 1), answer]) };
  return { ...about, kind: 1, content: text, tags: quote ? [['q', quote.id, '', quote.pubkey]] : [] };
}

// An article that changes a published one keeps its tags. The text of that one is not needed for it, and would double the size.
function articleInner(draft: ArticleDraft): Inner {
  const { title, summary, image, topics, text, of, name } = draft;
  const tagsOf = (values: [string, string][]) => values.filter(([, value]) => value.trim());
  return {
    kind: ARTICLE_KIND, created_at: draft.at, content: text,
    tags: [['d', of?.tags.find(t => t[0] === 'd')?.[1] ?? name ?? nameFor(title, draft.id)], ...tagsOf([['title', title], ['summary', summary], ['image', image]]), ...topicsIn(topics).map(topic => ['t', topic])],
    nostru: { topics, image, pictures: named(draft.pictures), ...(of ? { of: { ...quoted(of), content: '' } } : {}), ...(name ? { name } : {}) },
  };
}

export const innerOf = (shared: Shared): Inner => ('post' in shared ? postInner(shared.post) : articleInner(shared.article));

// The same for the same draft on every computer, whenever it was saved
export function markOf(shared: Shared): string {
  const { created_at: _, ...rest } = innerOf(shared);
  return bytesToHex(sha256(new TextEncoder().encode(JSON.stringify(rest)))).slice(0, 32);
}

// --- reading ---

const words = (value: unknown): string => (typeof value === 'string' ? value : '');
const maybe = <K extends string>(name: K, value: unknown): Partial<Record<K, string>> => (typeof value === 'string' && value ? { [name]: value } as Partial<Record<K, string>> : {});
const isTags = (value: unknown): value is string[][] => Array.isArray(value) && value.every(tag => Array.isArray(tag) && tag.length > 0 && tag.every(word => typeof word === 'string'));

function readPictures(value: unknown): DraftPicture[] {
  return (Array.isArray(value) ? value : []).slice(0, 100).flatMap(one => {
    const { name, alt, type, width, height, hash } = (one ?? {}) as Record<string, unknown>;
    return typeof name === 'string' && typeof type === 'string' && typeof hash === 'string' && /^[0-9a-f]{64}$/.test(hash)
      ? [{ name, alt: words(alt), type, width: Number(width) || 0, height: Number(height) || 0, hash, key: '', nonce: '' }] : [];
  });
}

function readEvent(value: unknown): NostrEvent | undefined {
  const event = value as Partial<NostrEvent> | null | undefined;
  const good = event && [event.id, event.pubkey].every(word => typeof word === 'string' && /^[0-9a-f]{64}$/.test(word))
    && typeof event.content === 'string' && typeof event.sig === 'string' && Number.isSafeInteger(event.kind) && Number.isSafeInteger(event.created_at) && isTags(event.tags);
  return good ? quoted(event as NostrEvent) : undefined;
}

function readPoll(value: unknown): NewPoll | undefined {
  const poll = value as NewPoll | null | undefined;
  return poll && Array.isArray(poll.answers) && poll.answers.every(a => typeof a === 'string') && typeof poll.multiple === 'boolean' ? poll : undefined;
}

// What is inside, as a draft with this id. null for what Nostru has no place for, such as the draft of an answer or a message.
export function readInner(text: string, id: string): Shared | null {
  let inner: Partial<Inner>;
  try { inner = JSON.parse(text) as Partial<Inner>; } catch { return null; }
  if (typeof inner !== 'object' || inner === null || typeof inner.content !== 'string' || !isTags(inner.tags) || !SHOWN_DRAFTS.includes(inner.kind ?? -1)) return null;
  const { kind, content, tags } = inner as Inner;
  const at = Number.isSafeInteger(inner.created_at) ? inner.created_at! : Math.floor(Date.now() / 1000);
  const own = typeof inner.nostru === 'object' && inner.nostru !== null ? inner.nostru : null;
  if (kind === ARTICLE_KIND) {
    const said = textOf({ tags, content, created_at: at });
    const d = tags.find(t => t[0] === 'd')?.[1] ?? '';
    // Another app says by this date that the article is out already
    const out = !own && d && tags.some(t => t[0] === 'published_at');
    const of = own ? readEvent(own.of) : out ? { id: '', sig: '', pubkey: '', kind, created_at: 0, tags, content: '' } : undefined;
    const name = own ? words(own.name) : out ? '' : d;
    const pictures = readPictures(own?.pictures);
    return { article: {
      id, at, ...said, ...(own ? { topics: words(own.topics), image: words(own.image) } : {}),
      ...(of ? { of } : {}), ...(name ? { name } : {}), ...(pictures.length ? { pictures } : {}),
    } };
  }
  if (!own) return kind === 1 && !tags.some(t => t[0] === 'e') ? { post: { id, at, text: content, pictures: [], source: null } } : null;
  const clip = own.clip as Partial<Clip> | undefined;
  const quote = readEvent(own.quote), poll = readPoll(own.poll);
  return { post: {
    id, at, text: words(own.text), pictures: readPictures(own.pictures), ...(quote ? { quote } : {}),
    ...(clip && typeof clip.page === 'string' ? { clip: { page: clip.page, ...maybe('title', clip.title), ...maybe('text', clip.text), ...maybe('context', clip.context), surface: 'panel', windowId: -1, at: 0 } satisfies Clip, asMark: own.asMark === true } : {}),
    ...(poll ? { poll } : {}), source: words(own.source) || null,
  } };
}

// How often each computer had changed it, so that a version which does not know of another one is found out. Only Nostru writes it.
const MOST_COMPUTERS = 60;

export const withVersions = (inner: Inner, versions: Versions): Inner => ({ ...inner, nostru: { ...inner.nostru, v: versions } });

export function versionsIn(text: string): Versions | null {
  try {
    const v = (JSON.parse(text) as { nostru?: { v?: unknown } }).nostru?.v;
    if (typeof v !== 'object' || v === null || Array.isArray(v)) return null;
    return Object.fromEntries(Object.entries(v).filter(([name, n]) => /^[0-9a-f]{8}$/.test(name) && Number.isSafeInteger(n) && (n as number) > 0).slice(0, MOST_COMPUTERS)) as Versions;
  } catch {
    return null;
  }
}

export const knowsAll = (theirs: Versions, ours: Versions = {}) => Object.entries(ours).every(([name, n]) => (theirs[name] ?? 0) >= n);
export const bothOf = (a: Versions = {}, b: Versions = {}): Versions => Object.fromEntries([...new Set([...Object.keys(a), ...Object.keys(b)])].map(name => [name, Math.max(a[name] ?? 0, b[name] ?? 0)]));

// What this computer knows about the pictures stays: only here are the bytes, and what opens them
export function withOwnPictures(from: DraftPicture[] = [], own: DraftPicture[] = []): DraftPicture[] {
  return from.map(picture => own.find(mine => mine.hash === picture.hash && mine.key) ?? picture)
    .map((picture, i) => ({ ...picture, name: from[i].name, alt: from[i].alt }));
}
