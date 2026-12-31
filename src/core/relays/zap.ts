import type NDK from '@nostr-dev-kit/ndk';
import { DEFAULT_RELAYS } from '../ndk/config';
import { safeRelay } from '../dm/relays';
import type { RelayConfig } from '../store/relays';
import { findRelayList } from './own';

const EACH = 4; // the wallet's server gets these names in a web address, which must stay short

const plain = (url: string) => url.replace(/\/+$/, '').toLowerCase();
const readable = (list: RelayConfig[]) => list.filter(r => r.read).map(r => safeRelay(r.url)).filter(url => url !== null);

// Where the receipt of a zap goes: to the relays that I read, so that I see it, and to those that the other person reads.
// In a live first to its own, where the viewers look.
export function zapRelays(mine: RelayConfig[], theirs: RelayConfig[], live: string[] = []): string[] {
  const urls = [...live.slice(0, EACH), ...readable(mine).slice(0, EACH), ...readable(theirs).slice(0, EACH)];
  const once = urls.filter((url, i) => urls.findIndex(other => plain(other) === plain(url)) === i);
  return once.length ? once : [...DEFAULT_RELAYS];
}

// A zap does not wait long for the other person's list: without it the receipt still reaches the user's own relays
export async function relaysOf(ndk: NDK, pubkey: string): Promise<RelayConfig[]> {
  const list = await findRelayList(ndk, pubkey).catch(() => 'uncertain' as const);
  return Array.isArray(list) ? list : [];
}
