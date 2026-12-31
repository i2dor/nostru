import { NDKRelayStatus, type default as NDK } from '@nostr-dev-kit/ndk';
import { askThese, safeRelay } from '../dm/relays';
import { fetchLatestEvent } from '../events/fetch';
import { addOwnRelay } from '../ndk/instance';
import type { RelayConfig } from '../store/relays';

export const MAX_LISTED = 10;
// Keeps the relay lists of most accounts. NDK already asks it where people write.
const LISTS_RELAY = 'wss://purplepag.es';

const plain = (url: string) => url.replace(/\/+$/, '').toLowerCase();

// The relays in someone's public list (NIP-65, kind 10002). An address without a mark is for reading and writing.
export function readRelayList(tags: string[][]): RelayConfig[] {
  const found = new Map<string, RelayConfig>();
  for (const [name, address, mark] of tags) {
    const url = name === 'r' ? safeRelay(address) : null;
    if (!url) continue;
    const before = found.get(plain(url));
    if (!before && found.size === MAX_LISTED) continue;
    found.set(plain(url), {
      url: before?.url ?? url,
      read: before?.read || mark !== 'write',
      write: before?.write || mark !== 'read',
    });
  }
  return [...found.values()];
}

// 'none': there is no list, or nothing in it can be used. 'uncertain': too few relays answered to say so.
export async function findRelayList(ndk: NDK, pubkey: string): Promise<RelayConfig[] | 'none' | 'uncertain'> {
  const result = await fetchLatestEvent(ndk, { kinds: [10002], authors: [pubkey] });
  let tags = result.status === 'found' ? result.event.tags : null;
  let certain = result.status !== 'uncertain';
  if (!tags) {
    const { event, answered } = await askThese([LISTS_RELAY], 10002, pubkey);
    tags = event?.tags ?? null;
    certain = certain && answered > 0;
  }
  const list = readRelayList(tags ?? []);
  if (list.length) return list;
  return tags || certain ? 'none' : 'uncertain';
}

export function sameRelays(a: RelayConfig[], b: RelayConfig[]): boolean {
  const text = (list: RelayConfig[]) => list.map(r => `${plain(r.url)} ${r.read} ${r.write}`).sort().join('\n');
  return text(a) === text(b);
}

// Connects to these relays and leaves the others. Those that stay keep their connection.
export function switchRelays(ndk: NDK, urls: string[]): void {
  const wanted = new Set(urls.map(plain));
  for (const url of [...ndk.pool.relays.keys()]) {
    if (!wanted.has(plain(url))) ndk.pool.removeRelay(url);
  }
  ndk.explicitRelayUrls = ndk.explicitRelayUrls.filter(url => wanted.has(plain(url))); // or NDK goes on asking the others
  for (const url of urls) addOwnRelay(ndk, url);
}

export function isUp(ndk: NDK, url: string): boolean {
  return [...ndk.pool.relays.values()].some(r => plain(r.url) === plain(url) && r.status >= NDKRelayStatus.CONNECTED);
}
