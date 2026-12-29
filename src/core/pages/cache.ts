import type { NostrEvent } from 'nostr-tools';
import { getWotCache } from '../store/wot';

// The comments that people made on web pages lately. Kept in the session storage, which is memory only.
export interface PageCache {
  at: number; // when the relays were asked last
  events: NostrEvent[];
}

const MAX_BYTES = 3_000_000; // Chrome gives the whole session storage 10 MB
export const pageCacheKey = (pubkey: string) => `nostru:pages:${pubkey}`;
export const pageFollowsKey = (pubkey: string) => `nostru:pageFollows:${pubkey}`;
const countsKey = (pubkey: string) => `nostru:pageCounts:${pubkey}`;
const marksKey = (pubkey: string) => `nostru:pageMarks:${pubkey}`;

export async function getPageCache(pubkey: string): Promise<PageCache | null> {
  const key = pageCacheKey(pubkey);
  return ((await chrome.storage.session.get(key))[key] as PageCache | undefined) ?? null;
}

// When there are too many, those of the user's network stay first, then the newest: a flood of spam pushes out nothing
export async function savePageCache(pubkey: string, { at, events }: PageCache, network: Set<string>): Promise<void> {
  const order = [...events].sort((a, b) => Number(network.has(b.pubkey)) - Number(network.has(a.pubkey)) || b.created_at - a.created_at);
  const kept: NostrEvent[] = [];
  let bytes = 0;
  for (const event of order) {
    bytes += JSON.stringify(event).length;
    if (bytes > MAX_BYTES) break;
    kept.push(event);
  }
  await chrome.storage.session.set({ [pageCacheKey(pubkey)]: { at, events: kept } });
}

export async function savePageFollows(pubkey: string, follows: string[]): Promise<void> {
  await chrome.storage.session.set({ [pageFollowsKey(pubkey)]: follows });
}

// Whose comments count: the user, the people the user follows, and those close to them. The first two also when the
// list of the network is not there, for example because the people followed do not follow anyone yet.
export async function getPeople(pubkey: string): Promise<string[]> {
  const key = pageFollowsKey(pubkey);
  const [stored, wot] = await Promise.all([chrome.storage.session.get(key), getWotCache(pubkey)]);
  return [...new Set([pubkey, ...((stored[key] as string[] | undefined) ?? []), ...(wot?.entries ?? [])])];
}

// The numbers alone, for the icon: it needs them at each new page
export async function getPageCounts(pubkey: string): Promise<Record<string, number>> {
  const key = countsKey(pubkey);
  return ((await chrome.storage.session.get(key))[key] as Record<string, number> | undefined) ?? {};
}

// How many highlights each page has, so that the others need no look at the texts
export async function getPageMarks(pubkey: string): Promise<Record<string, number>> {
  const key = marksKey(pubkey);
  return ((await chrome.storage.session.get(key))[key] as Record<string, number> | undefined) ?? {};
}

export async function savePageCounts(pubkey: string, counts: Record<string, number>, marks: Record<string, number>): Promise<void> {
  await chrome.storage.session.set({ [countsKey(pubkey)]: counts, [marksKey(pubkey)]: marks });
}

export async function forgetPages(pubkey: string): Promise<void> {
  await chrome.storage.session.remove([pageCacheKey(pubkey), countsKey(pubkey), marksKey(pubkey), pageFollowsKey(pubkey)]);
}
