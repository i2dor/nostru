import type { NostrEvent } from 'nostr-tools';

// The first posts of the feed as it was last seen, with the names and faces of who wrote them, so that the next opening
// has something to show while the relays are asked. Kept in the session storage, which is memory only.
export const lastFeedKey = (pubkey: string) => `nostru:lastFeed:${pubkey}`;

export interface LastFeed<P> { posts: NostrEvent[]; people: Record<string, P> }

const MOST = 30;
const LONGEST = 20_000; // letters of one post
const KEPT_MS = 24 * 3600_000;

export async function getLastFeed<P>(pubkey: string): Promise<LastFeed<P> | null> {
  const key = lastFeedKey(pubkey);
  const kept = (await chrome.storage.session.get(key))[key] as (LastFeed<P> & { at: number }) | undefined;
  return kept && Date.now() - kept.at < KEPT_MS ? kept : null;
}

export async function saveLastFeed<P>(pubkey: string, posts: NostrEvent[], personOf: (pubkey: string) => P | undefined): Promise<void> {
  const few = posts.filter(post => JSON.stringify(post).length <= LONGEST).slice(0, MOST);
  const people: Record<string, P> = {};
  for (const { pubkey: who } of few) {
    const person = personOf(who);
    if (person) people[who] = person;
  }
  await chrome.storage.session.set({ [lastFeedKey(pubkey)]: { at: Date.now(), posts: few, people } });
}

export const forgetLastFeed = (pubkey: string): Promise<void> => chrome.storage.session.remove(lastFeedKey(pubkey));
