import type { NostrEvent } from 'nostr-tools';

// What the background told about lately. The screen Notifications shows it too, also when its own relays have not given
// it: what popped up must be there. Kept until the browser closes, and by then the relays have it.
const MAX = 50;
const MAX_LENGTH = 20_000; // letters in one of them, because Chrome gives this storage 10 MB

export const toldKey = (pubkey: string) => `nostru:told:${pubkey}`;

export async function getTold(pubkey: string): Promise<NostrEvent[]> {
  return ((await chrome.storage.session.get(toldKey(pubkey)))[toldKey(pubkey)] as NostrEvent[] | undefined) ?? [];
}

export async function addTold(pubkey: string, events: NostrEvent[]): Promise<void> {
  const small = events.filter(event => JSON.stringify(event).length <= MAX_LENGTH);
  if (small.length === 0) return;
  const before = (await getTold(pubkey)).filter(event => !small.some(({ id }) => id === event.id));
  await chrome.storage.session.set({ [toldKey(pubkey)]: [...before, ...small].slice(-MAX) });
}

export const forgetTold = (pubkey: string) => chrome.storage.session.remove(toldKey(pubkey));
