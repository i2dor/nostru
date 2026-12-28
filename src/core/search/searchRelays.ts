import type { NDKFilter } from '@nostr-dev-kit/ndk';

export const SEARCH_RELAYS: readonly string[] = [
  'wss://search.nos.today',
  'wss://relay.ditto.pub',
];

// Only these relays understand "search" (NIP-50). Others may ignore it and send unrelated events.
export function relaysForFilter(filter: NDKFilter, configured: string[]): string[] {
  if ('search' in filter) return [...SEARCH_RELAYS];
  return [...new Set([...configured, ...SEARCH_RELAYS])];
}
