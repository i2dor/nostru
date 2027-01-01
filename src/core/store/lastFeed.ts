import type { NostrEvent } from 'nostr-tools';
import { seal, unseal } from '../keys/seal';

// The first posts of the feed as it was last seen, with the names and faces of who wrote them, so that the next opening
// has something to show while the relays are asked, also after the browser was closed. Encrypted like the drafts, but
// nothing is lost with it: what the key does not open is written over.
export const lastFeedKey = (pubkey: string) => `nostru:lastFeed:${pubkey}`;
const LABEL = 'nostru:lastFeed-v1';

export interface LastFeed<P> { posts: NostrEvent[]; people: Record<string, P> }

const MOST = 30;
const LONGEST = 20_000; // letters of one post
const KEPT_MS = 3 * 24 * 3600_000;

export async function getLastFeed<P>(pubkey: string, secretHex: string): Promise<LastFeed<P> | null> {
  const key = lastFeedKey(pubkey);
  const stored = (await chrome.storage.local.get(key))[key] as string | undefined;
  const plain = stored ? await unseal(stored, secretHex, LABEL) : null;
  const kept = plain ? JSON.parse(plain) as LastFeed<P> & { at: number } : null;
  return kept && Date.now() - kept.at < KEPT_MS ? kept : null;
}

export async function saveLastFeed<P>(pubkey: string, secretHex: string, posts: NostrEvent[], personOf: (pubkey: string) => P | undefined): Promise<void> {
  const few = posts.filter(post => JSON.stringify(post).length <= LONGEST).slice(0, MOST);
  const people: Record<string, P> = {};
  for (const { pubkey: who } of few) {
    const person = personOf(who);
    if (person) people[who] = person;
  }
  await chrome.storage.local.set({ [lastFeedKey(pubkey)]: await seal(JSON.stringify({ at: Date.now(), posts: few, people }), secretHex, LABEL) });
}
