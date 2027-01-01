import type { NostrEvent } from 'nostr-tools';
import { getPageCache } from '../pages/cache';
import { newsOnPages } from '../pages/talked';
import { getBlocks } from '../store/blocks';
import { getMutes } from '../store/mutes';
import { getShown } from './known';

// Which comments on the user's pages Nostru told about already. Kept apart from the other news (known.ts), which is
// looked for at the same time.
export const pageNewsKey = (pubkey: string) => `notif_pages:${pubkey}`;
const MAX_KNOWN = 1000;

interface Told { from: number; ids: string[] } // nothing before `from` is news

// The new ones since the last look. At the first look there are none: what is there is old.
export async function newOnPages(pubkey: string, now = Math.floor(Date.now() / 1000)): Promise<NostrEvent[]> {
  const key = pageNewsKey(pubkey);
  const [cache, blocks, mutes, shown, kept] = await Promise.all([getPageCache(pubkey), getBlocks(pubkey), getMutes(pubkey), getShown(pubkey), chrome.storage.local.get(key)]);
  const told = kept[key] as Told | undefined;
  if (!told) { await chrome.storage.local.set({ [key]: { from: now, ids: [] } satisfies Told }); return []; }
  const known = new Set([...told.ids, ...shown]);
  const hidden = new Set([...blocks, ...mutes]);
  const fresh = newsOnPages(cache?.events ?? [], pubkey, who => hidden.has(who)).filter(event => event.created_at > told.from && !known.has(event.id));
  if (fresh.length > 0) await chrome.storage.local.set({ [key]: { from: told.from, ids: [...told.ids, ...fresh.map(event => event.id)].slice(-MAX_KNOWN) } satisfies Told });
  return fresh.reverse();
}
