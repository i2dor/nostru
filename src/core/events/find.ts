import type NDK from '@nostr-dev-kit/ndk';
import { NDKRelaySet, type NDKEvent, type NDKFilter } from '@nostr-dev-kit/ndk';
import { ownRelays } from '../feed/near';
import { safeRelay } from '../relays/safe';

export type Wanted = { id: string; author?: string } | { kind: number; pubkey: string; identifier: string };

const MOST_RELAYS = 2; // whoever wrote the link chose them, and each one sees that somebody asks

export const namedRelays = (relays: string[] = []): string[] =>
  [...new Set(relays.map(safeRelay).filter((url): url is string => url !== null))].slice(0, MOST_RELAYS);

// A post that a link names. First at the user's relays, then where its author writes, and last at the relays that the
// link itself names. near: only at the user's own relays, for a link in a private message. Its sender can own the other
// relays, also the one where the author writes, and would see when it is read, and from which address.
export async function findPost(ndk: NDK, wanted: Wanted, relays?: string[], near = false): Promise<NDKEvent | null> {
  const filter: NDKFilter = 'id' in wanted ? { ids: [wanted.id] } : { kinds: [wanted.kind], authors: [wanted.pubkey], '#d': [wanted.identifier] };
  if (near) return ndk.fetchEvent(filter, undefined, ownRelays(ndk));
  const found = await ndk.fetchEvent(filter);
  if (found) return found;
  if ('id' in wanted && wanted.author) {
    // With the author named, NDK asks the relays where that person writes
    const there = await ndk.fetchEvent({ ...filter, authors: [wanted.author] });
    if (there) return there;
  }
  const named = namedRelays(relays);
  return named.length > 0 ? ndk.fetchEvent(filter, undefined, NDKRelaySet.fromRelayUrls(named, ndk)) : null;
}
