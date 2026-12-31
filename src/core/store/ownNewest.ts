import { alone } from './alone';
import type { NostrEvent } from 'nostr-tools';

// The newest version of each list and of the profile that this browser saw of an account. A relay that is behind, or that
// lies, may answer first with an old one, and the next change would then be made on top of it.
export const ownNewestKey = (pubkey: string) => `nostru:ownNewest:${pubkey}`;

type Kept = Record<string, NostrEvent>;

// Only what a new version replaces whole
export const isWhole = (kind: number) => kind === 0 || kind === 3 || (kind >= 10_000 && kind < 20_000);

export const isNewer = (a: Pick<NostrEvent, 'id' | 'created_at'>, b: Pick<NostrEvent, 'id' | 'created_at'> | undefined) =>
  !b || a.created_at > b.created_at || (a.created_at === b.created_at && a.id < b.id);

const all = async (pubkey: string): Promise<Kept> => ((await chrome.storage.local.get(ownNewestKey(pubkey)))[ownNewestKey(pubkey)] as Kept | undefined) ?? {};

export async function getOwnNewest(pubkey: string, kind: number): Promise<NostrEvent | undefined> {
  return isWhole(kind) ? (await all(pubkey))[kind] : undefined;
}

export async function keepOwnNewest(event: NostrEvent): Promise<void> {
  if (!isWhole(event.kind)) return;
  await alone('nostru:ownNewest', async () => {
    const kept = await all(event.pubkey);
    if (!isNewer(event, kept[event.kind])) return;
    const { id, pubkey, created_at, kind, tags, content, sig } = event;
    await chrome.storage.local.set({ [ownNewestKey(pubkey)]: { ...kept, [kind]: { id, pubkey, created_at, kind, tags, content, sig } } });
  });
}
