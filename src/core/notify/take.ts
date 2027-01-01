import type { NostrEvent } from 'nostr-tools';
import { addKnown, askFrom, getKnown, getShown } from './known';

const seenKey = (pubkey: string) => `notif_last_seen:${pubkey}`;

// The date of the newest news that the user was told about. The first time it is an hour ago, and no flood comes.
export async function getLastSeen(pubkey: string): Promise<number> {
  const kept = (await chrome.storage.local.get(seenKey(pubkey)))[seenKey(pubkey)] as number | undefined;
  if (kept) return kept;
  const from = Math.floor(Date.now() / 1000) - 3600;
  await chrome.storage.local.set({ [seenKey(pubkey)]: from });
  return from;
}

// From when on relays are asked
export async function newsSince(pubkey: string): Promise<number> {
  const lastSeen = await getLastSeen(pubkey);
  return askFrom(await getKnown(pubkey) ?? { from: lastSeen, ids: [] }, lastSeen);
}

// Takes what relays gave and tells about what is new. One after the other, because the same thing comes from several
// relays at the same time, and from the look every few minutes too.
let turn: Promise<unknown> = Promise.resolve();
export function takeNews(...args: Parameters<typeof take>): Promise<void> {
  const taken = turn.catch(() => { /* the next one starts anyway */ }).then(() => take(...args));
  turn = taken;
  return taken;
}

async function take(pubkey: string, given: NostrEvent[], since: number, isNews: (event: NostrEvent) => boolean, tell: (fresh: NostrEvent[]) => Promise<void>): Promise<void> {
  const [lastSeen, told, shown] = [await getLastSeen(pubkey), await getKnown(pubkey), await getShown(pubkey)];
  const known = told ?? { from: lastSeen, ids: [] };
  const seen = new Set<string>([...known.ids, ...shown]);
  // False dates too: one in the future would hide everything that comes before it
  const now = Math.floor(Date.now() / 1000);
  const fresh = given.filter(event => {
    if (seen.has(event.id) || event.created_at < since || event.created_at >= now + 600 || !isNews(event)) return false;
    seen.add(event.id); // only then: a false copy from one relay must not hide the true one
    return true;
  }).sort((a, b) => a.created_at - b.created_at);
  if (fresh.length > 0) await tell(fresh);
  if (fresh.length > 0 || !told) await addKnown(pubkey, known, fresh.map(event => event.id));
  if (fresh.length > 0) await chrome.storage.local.set({ [seenKey(pubkey)]: Math.max(lastSeen, ...fresh.map(event => event.created_at)) });
}
