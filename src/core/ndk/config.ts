// The background asks only the first three for notifications, so a relay that most networks reach comes first.
export const DEFAULT_RELAYS = [
  'wss://relay.primal.net',
  'wss://nos.lol',
  'wss://relay.snort.social',
  'wss://relay.damus.io',
  'wss://offchain.pub',
  'wss://nostr.bitcoiner.social',
] as const;
