import type NDK from '@nostr-dev-kit/ndk';
import { getSavedRelays } from '../store/relays';
import { fetchLatestEvent } from './fetch';
import { sendTo } from './publish';

// A relay can lose what it had, or be away when a profile was saved. So once a day this browser looks at the user's own
// profile, follow list and relay list, keeps the newest of each (see fetchLatestEvent), and brings it to all their relays.
// Nothing new is signed.
const KINDS = [0, 3, 10002];
const EVERY_MS = 24 * 3600 * 1000;
export const broughtKey = (pubkey: string) => `nostru:brought:${pubkey}`;

export async function keepOwn(ndk: NDK, pubkey: string, now = Date.now()): Promise<void> {
  const key = broughtKey(pubkey);
  const last = (await chrome.storage.local.get(key))[key];
  if (typeof last === 'number' && last <= now && now - last < EVERY_MS) return;
  await chrome.storage.local.set({ [key]: now }); // another window need not do it too
  let missed = false;
  const relays = (await getSavedRelays(pubkey)).filter(relay => relay.write).map(relay => relay.url);
  for (const kind of KINDS) {
    const found = await fetchLatestEvent(ndk, { kinds: [kind], authors: [pubkey] });
    if (found.status === 'uncertain') missed = true;
    // What no relay has any more may have been deleted on purpose, in another app. It stays here, for when the user edits it.
    if (found.status === 'found' && !found.onlyHere && relays.length > 0) await sendTo(ndk, found.event, relays).catch(() => { /* again tomorrow */ });
  }
  if (missed) await chrome.storage.local.remove(key); // the next time Nostru opens
}
