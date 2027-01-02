import type { NDKEvent } from '@nostr-dev-kit/ndk';
import type { Post } from '../events/publish';
import { topicsIn } from '../events/longform';
import { pageAddress } from './address';

// Web pages that people recommend to everyone (NIP-B0). One for each page and person: a new version takes the place of the old one.
export const WEBMARK_KIND = 39701;

export interface Webmark {
  address: string;
  title: string;
  about: string;
  topics: string[];
  at: number; // when it was first published
}

const MAX_TITLE = 300;
const MAX_TOPICS = 12;

// Without https://, as the rules want it. Other apps then find the same page.
export const webmarkName = (address: string): string => address.replace(/^https:\/\//, '');

export function webmarkTags({ address, title, topics, at }: Omit<Webmark, 'about'>): string[][] {
  return [
    ['d', webmarkName(address)],
    ['published_at', String(at)],
    ...(title.trim() ? [['title', title.trim().slice(0, MAX_TITLE)]] : []),
    ...topics.map(topic => ['t', topic]),
  ];
}

// null for what names no web page
export function readWebmark(event: Pick<NDKEvent, 'kind' | 'tags' | 'content' | 'created_at'>): Webmark | null {
  if (event.kind !== WEBMARK_KIND) return null;
  const value = (name: string) => event.tags.find(tag => tag[0] === name)?.[1]?.trim() ?? '';
  const name = value('d');
  if (!name || /\s/.test(name)) return null;
  const address = pageAddress(/^[a-z][a-z0-9+.-]*:\/\//i.test(name) ? name : `https://${name}`);
  if (!address || !new URL(address).hostname.includes('.')) return null;
  const made = event.created_at ?? 0;
  const first = Number(value('published_at'));
  return {
    address,
    title: value('title').slice(0, MAX_TITLE),
    about: event.content.trim(),
    topics: topicsIn(`${event.tags.filter(tag => tag[0] === 't').map(tag => (tag[1] ?? '').replace(/,/g, ' ')).join(',')},`).slice(0, MAX_TOPICS),
    at: Number.isInteger(first) && first > 0 && first <= made ? first : made,
  };
}

const OWN_TAGS = ['d', 'published_at', 'title', 't'];

// old: the version that this one takes the place of. It keeps its name, its first date and what other apps wrote into it.
export function webmarkOf(mark: Omit<Webmark, 'at'>, old?: Pick<NDKEvent, 'kind' | 'tags' | 'content' | 'created_at'>, now = Math.floor(Date.now() / 1000)): { post: Post; at: number } {
  const at = Math.max(now, (old?.created_at ?? 0) + 1);
  const tags = webmarkTags({ ...mark, at: (old && readWebmark(old)?.at) ?? at });
  const name = old?.tags.find(tag => tag[0] === 'd');
  if (name) tags[0] = ['d', name[1]];
  return { post: { kind: WEBMARK_KIND, content: mark.about, tags: [...tags, ...(old?.tags.filter(tag => !OWN_TAGS.includes(tag[0])) ?? [])] }, at };
}

// What the user typed or pasted as the address of a page
export function typedPage(text: string): string | null {
  const trimmed = text.trim();
  if (!trimmed || /\s/.test(trimmed)) return null;
  const address = pageAddress(/^[a-z][a-z0-9+.-]*:/i.test(trimmed) ? trimmed : `https://${trimmed}`);
  return address && new URL(address).hostname.includes('.') ? address : null;
}

// The newest version of each, the latest first
export function newestWebmarks(events: NDKEvent[]): { event: NDKEvent; mark: Webmark }[] {
  const newest = new Map<string, { event: NDKEvent; mark: Webmark }>();
  for (const event of events) {
    const mark = readWebmark(event);
    if (!mark) continue;
    const key = `${event.pubkey} ${event.tags.find(tag => tag[0] === 'd')?.[1]}`;
    const before = newest.get(key)?.event;
    if (!before || (event.created_at ?? 0) > (before.created_at ?? 0) || (event.created_at === before.created_at && event.id < before.id)) newest.set(key, { event, mark });
  }
  return [...newest.values()].sort((a, b) => b.mark.at - a.mark.at);
}
