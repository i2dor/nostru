import type NDK from '@nostr-dev-kit/ndk';
import { NDKEvent } from '@nostr-dev-kit/ndk';
import { publicAddress } from '../relays/safe';
import { isAhead } from '../time';

// One line that stands next to a name for a while (NIP-38). A new one takes the place of the old one of the same sort.
export const STATUS_KIND = 30315;
export const STATUS_SORTS = ['general', 'music'] as const; // the two that the standard names
export type StatusSort = (typeof STATUS_SORTS)[number];
export const LONGEST_STATUS = 100; // of the user
const LONGEST_SHOWN = 200;         // of others, who may use another app

export interface Status {
  sort: StatusSort;
  text: string;         // empty: taken away
  link: string | null;
  until: number | null; // in seconds, null when it has no end
  at: number;
  id: string;
}

type Written = { id?: string; kind?: number; created_at?: number; content: string; tags: string[][] };

// On one line, without signs that cannot be seen or that turn the text around
const HIDDEN = /[\u0000-\u001f\u007f-\u009f\u200b\u200e\u200f\u2028-\u202e\u2060-\u2069\ufeff]/g;
const oneLine = (text: string, longest: number) => Array.from(text.replace(HIDDEN, ' ').replace(/\s+/g, ' ').trim()).slice(0, longest).join('');

export function statusOf(event: Written): Status | null {
  const tag = (name: string) => event.tags.find(t => t[0] === name)?.[1];
  const sort = STATUS_SORTS.find(s => s === tag('d'));
  const at = event.created_at ?? 0;
  if (event.kind !== STATUS_KIND || !sort || isAhead(at)) return null;
  const end = tag('expiration');
  const until = end !== undefined && /^\d{1,12}$/.test(end) ? Number(end) : null;
  return { sort, text: oneLine(event.content, LONGEST_SHOWN), link: publicAddress(tag('r')), until, at, id: event.id ?? '' };
}

export const isOver = ({ text, until }: Status, now = Date.now()): boolean => !text || (until !== null && until <= now / 1000);

// For how long, as the user picks it. 0: until they take it away
export const STATUS_HOURS = [[1, '1 hour'], [4, '4 hours'], [24, '1 day'], [168, '1 week'], [0, 'No end']] as const;

export interface NewStatus { text: string; link: string; hours: number }

export function statusTags({ link, hours }: Pick<NewStatus, 'link' | 'hours'>, at: number): string[][] {
  const address = publicAddress(link);
  return [['d', 'general'], ...(address ? [['r', address]] : []), ...(hours > 0 ? [['expiration', String(at + hours * 3600)]] : [])];
}

// before: the one that it replaces. An empty text takes the status away, in every app that shows it.
export async function publishStatus(ndk: NDK, wish: NewStatus | null, before?: Pick<Status, 'at'> | null, sort: StatusSort = 'general'): Promise<NDKEvent> {
  const at = Math.max(Math.floor(Date.now() / 1000), (before?.at ?? 0) + 1);
  const event = new NDKEvent(ndk, {
    kind: STATUS_KIND,
    content: wish ? oneLine(wish.text, LONGEST_STATUS) : '',
    tags: wish ? statusTags(wish, at) : [['d', sort]],
    created_at: at,
  });
  await event.sign();
  await event.publish().catch(() => { throw new Error('No relay took it. Check your internet connection and try again.'); });
  return event;
}
