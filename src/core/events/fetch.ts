import type NDK from '@nostr-dev-kit/ndk';
import { NDKRelaySet, type NDKSubscription } from '@nostr-dev-kit/ndk';
import { type NDKFilter, type NDKEvent } from '@nostr-dev-kit/ndk';

const FETCH_TIMEOUT_MS = 5000;

export type FetchResult =
  | { status: 'found'; event: NDKEvent }
  | { status: 'not_found'; responded: number; total: number }
  | { status: 'uncertain'; responded: number; total: number };

// In-memory cache: last published event per `${pubkey}:${kind}`.
// Prevents rapid back-to-back publishes from losing each other's work.
const publishedCache = new Map<string, NDKEvent>();

const publishedListeners = new Set<(pubkey: string, kind: number, event: NDKEvent) => void>();

// Tells open screens that this device just published a newer version of a list
export function onPublished(listener: (pubkey: string, kind: number, event: NDKEvent) => void): () => void {
  publishedListeners.add(listener);
  return () => { publishedListeners.delete(listener); };
}

export function recordPublished(pubkey: string, kind: number, event: NDKEvent): void {
  const key = `${pubkey}:${kind}`;
  const existing = publishedCache.get(key);
  if (!existing || (event.created_at ?? 0) > (existing.created_at ?? 0)) {
    publishedCache.set(key, event);
    for (const listener of publishedListeners) listener(pubkey, kind, event);
  }
}

function buildRelayUrls(ndk: NDK, authors?: string[]): string[] {
  const urls = new Set<string>();
  for (const relay of ndk.pool.relays.values()) {
    urls.add(relay.url);
  }
  // Also include write relays the outbox model has discovered for these authors
  if (authors?.length) {
    const tracker = (ndk as NDK & {
      outboxTracker?: { data: { get(pk: string): { writeRelays?: Set<string> } | undefined } };
    }).outboxTracker;
    if (tracker?.data) {
      for (const pk of authors) {
        const entry = tracker.data.get(pk);
        if (entry?.writeRelays) {
          for (const url of entry.writeRelays) urls.add(url);
        }
      }
    }
  }
  return Array.from(urls);
}

// not_found threshold: at least half of list (minimum 2), or all if list < 2
function notFoundThreshold(total: number): number {
  if (total < 2) return total;
  return Math.max(2, Math.ceil(total / 2));
}

export async function fetchLatestEvent(
  ndk: NDK,
  filter: NDKFilter,
): Promise<FetchResult> {
  const relayUrls = buildRelayUrls(ndk, filter.authors as string[] | undefined);
  const totalRelays = relayUrls.length;
  if (totalRelays === 0) return { status: 'uncertain', responded: 0, total: 0 };

  return new Promise<FetchResult>(resolve => {
    const events: NDKEvent[] = [];
    let settled = false;

    function pickBest(): NDKEvent {
      const sorted = [...events].sort((a, b) => {
        const diff = (b.created_at ?? 0) - (a.created_at ?? 0);
        if (diff !== 0) return diff;
        return (a.id ?? '').localeCompare(b.id ?? '');
      });
      return sorted[0];
    }

    function getEoseSeen(): number {
      return (sub as NDKSubscription & { eosesSeen: Set<unknown> }).eosesSeen?.size ?? 0;
    }

    function finish() {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      clearInterval(pollId);
      sub.stop();

      const responded = getEoseSeen();

      // Check last-published cache (handles rapid back-to-back publishes)
      let best: NDKEvent | null = events.length > 0 ? pickBest() : null;
      const fAuthors = filter.authors as string[] | undefined;
      const fKinds = filter.kinds as number[] | undefined;
      if (fAuthors?.length === 1 && fKinds?.length === 1) {
        const cached = publishedCache.get(`${fAuthors[0]}:${fKinds[0]}`);
        if (cached && (!best || (cached.created_at ?? 0) > (best.created_at ?? 0))) {
          best = cached;
        }
      }

      if (best) {
        resolve({ status: 'found', event: best });
        return;
      }

      const threshold = notFoundThreshold(totalRelays);
      if (responded >= threshold) {
        resolve({ status: 'not_found', responded, total: totalRelays });
      } else {
        resolve({ status: 'uncertain', responded, total: totalRelays });
      }
    }

    function checkEose() {
      if (getEoseSeen() >= totalRelays) finish();
    }

    const relaySet = NDKRelaySet.fromRelayUrls(relayUrls, ndk);
    const sub = ndk.subscribe(filter, { closeOnEose: false, relaySet });

    sub.on('event', (event: NDKEvent) => { events.push(event); });
    // Check EOSE on NDK's aggregate event (may fire early due to its own timeout;
    // only finishes if eosesSeen.size already matches all relays in our explicit list)
    sub.on('eose', checkEose);
    // Also poll in case per-relay EOSE arrives without triggering NDK's aggregate event
    const pollId = setInterval(checkEose, 100);

    const timer = setTimeout(finish, FETCH_TIMEOUT_MS);
  });
}
