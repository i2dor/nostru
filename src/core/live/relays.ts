import type { NostrEvent } from 'nostr-tools';
import { listen } from '../dm/socket';
import { SIGNAL_KIND } from './signals';

const AGAIN_MS = 4000;
const LONGEST_WAIT_MS = 60_000;

// Listens on all these relays for what is sent to a key, and connects again when a relay goes.
// onReady: the first relay listens
export function listenAll(urls: string[], pubkey: string, key: Uint8Array, onEvent: (event: NostrEvent) => void, onReady?: () => void): () => void {
  const seen = new Set<string>();
  const stops = new Map<string, () => void>();
  const timers = new Set<ReturnType<typeof setTimeout>>();
  let over = false;
  let ready = false;
  const connect = (url: string, wait: number) => {
    if (over) return;
    let worked = false;
    stops.set(url, listen(url, { kinds: [SIGNAL_KIND], '#p': [pubkey], since: Math.floor(Date.now() / 1000) - 60 }, key, {
      onEvent: event => {
        if (over || event?.kind !== SIGNAL_KIND || typeof event.id !== 'string' || seen.has(event.id)) return;
        seen.add(event.id);
        onEvent(event);
      },
      onStored: () => {
        worked = true;
        if (!ready) { ready = true; onReady?.(); }
      },
      onGone: () => {
        const timer = setTimeout(() => { timers.delete(timer); connect(url, Math.min(wait * 2, LONGEST_WAIT_MS)); }, worked ? AGAIN_MS : wait);
        timers.add(timer);
      },
    }));
  };
  for (const url of urls) connect(url, AGAIN_MS);
  return () => {
    over = true;
    for (const timer of timers) clearTimeout(timer);
    for (const stop of stops.values()) stop();
  };
}
