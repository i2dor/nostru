import type NDK from '@nostr-dev-kit/ndk';
import type { NDKEvent, NDKRelay } from '@nostr-dev-kit/ndk';
import type { RelayConfig } from '../store/relays';

const plain = (url: string) => url.replace(/\/+$/, '').toLowerCase();
const EVERYWHERE = [5, 10002]; // a deletion has to reach every relay that may have the post, and the relay list is about them all

// NDK sends everything to each relay that it is connected to. This holds back what is not meant for one with W off.
// Returns how to tell it that the list changed.
export function keepReadOnly(ndk: NDK, relays: RelayConfig[]): (relays: RelayConfig[]) => void {
  let silent = new Set<string>();
  const take = (list: RelayConfig[]) => { silent = new Set(list.filter(r => !r.write).map(r => plain(r.url))); };
  take(relays);

  const known = new WeakSet<NDKRelay>();
  const watch = (relay: NDKRelay) => {
    if (known.has(relay)) return;
    known.add(relay);
    const send = relay.publish.bind(relay);
    relay.publish = async (event: NDKEvent, ms?: number) => (silent.has(plain(relay.url)) && !EVERYWHERE.includes(event.kind ?? 1) ? false : send(event, ms));
  };
  for (const relay of ndk.pool.relays.values()) watch(relay);
  const add = ndk.pool.addRelay.bind(ndk.pool);
  ndk.pool.addRelay = (relay, connect) => { watch(relay); add(relay, connect); };
  return take;
}
