import type NDK from '@nostr-dev-kit/ndk';
import { NDKEvent, NDKRelaySet, type NDKFilter, type NDKSubscription } from '@nostr-dev-kit/ndk';
import type { NostrEvent } from 'nostr-tools';
import { safeRelay } from '../relays/safe';
import { getOwnNewest, isNewer, isWhole, keepOwnNewest } from '../store/ownNewest';
import { askRelay } from './askRelay';

const FETCH_TIMEOUT_MS = 5000;
const THEIR_RELAYS = 4; // of one person; a list can name thousands
const SLOW_TIMEOUT_MS = 12_000; // when too few relays answered by then, the silent ones are asked again directly

export type FetchResult =
  | { status: 'found'; event: NDKEvent; onlyHere?: true } // onlyHere: this browser kept it, no relay that answered has one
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

// For the next time, also after Nostru was closed
function keep(event: NDKEvent): void {
  try {
    void keepOwnNewest(event.rawEvent() as NostrEvent).catch(() => { /* it is asked for again */ });
  } catch { /* not signed */ }
}

export function recordPublished(pubkey: string, kind: number, event: NDKEvent): void {
  const key = `${pubkey}:${kind}`;
  const existing = publishedCache.get(key);
  if (!existing || (event.created_at ?? 0) > (existing.created_at ?? 0)) {
    publishedCache.set(key, event);
    for (const listener of publishedListeners) listener(pubkey, kind, event);
    keep(event);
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
          for (const url of [...entry.writeRelays].filter(url => safeRelay(url) !== null).slice(0, THEIR_RELAYS)) urls.add(url);
        }
      }
    }
  }
  return Array.from(urls);
}

const plainUrl = (url: string) => url.replace(/\/+$/, '').toLowerCase();

// not_found threshold: at least half of list (minimum 2), or all if list < 2
function notFoundThreshold(total: number): number {
  if (total < 2) return total;
  return Math.max(2, Math.ceil(total / 2));
}

// The user's own list of this kind as this browser last saw it. undefined: it is not about one of those.
async function keptOwn(ndk: NDK, { authors, kinds, ...rest }: NDKFilter): Promise<NostrEvent | null | undefined> {
  if (authors?.length !== 1 || kinds?.length !== 1 || !isWhole(kinds[0]) || Object.keys(rest).length > 0) return undefined;
  try {
    if ((await ndk.signer?.user())?.pubkey !== authors[0]) return undefined;
    return await getOwnNewest(authors[0], kinds[0]) ?? null;
  } catch {
    return undefined;
  }
}

export async function fetchLatestEvent(ndk: NDK, filter: NDKFilter): Promise<FetchResult> {
  const [result, kept] = await Promise.all([askRelays(ndk, filter), keptOwn(ndk, filter)]);
  // With too few answers another app may have written a newer one, so nothing is said about it
  if (kept === undefined || result.status === 'uncertain') return result;
  if (kept && (result.status === 'not_found' || isNewer(kept, { id: result.event.id, created_at: result.event.created_at ?? 0 }))) {
    return { status: 'found', event: new NDKEvent(ndk, kept), ...(result.status === 'not_found' && { onlyHere: true }) };
  }
  if (result.status === 'found') keep(result.event);
  return result;
}

async function askRelays(ndk: NDK, filter: NDKFilter): Promise<FetchResult> {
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

    const answered = new Set<string>(); // asked directly, see askRelay
    function whoAnswered(): Set<string> {
      const shared = [...((sub as NDKSubscription & { eosesSeen?: Set<{ url: string }> }).eosesSeen ?? [])];
      return new Set([...answered, ...shared.map(relay => plainUrl(relay.url))]);
    }

    function getEoseSeen(): number {
      return whoAnswered().size;
    }

    let asked: (() => void)[] = [];
    function askSilentRelays() {
      const { kinds, authors } = filter as { kinds?: number[]; authors?: string[] };
      if (!kinds || !authors) return;
      const done = whoAnswered();
      asked = relayUrls.filter(url => !done.has(plainUrl(url))).map(url => askRelay(
        url,
        { kinds, authors },
        event => { events.push(new NDKEvent(ndk, event)); },
        () => { answered.add(plainUrl(url)); },
      ));
    }

    function finish() {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      clearTimeout(slowTimer);
      clearInterval(pollId);
      for (const stop of asked) stop();
      sub.stop();

      const responded = getEoseSeen();

      // Check last-published cache (handles rapid back-to-back publishes)
      let best: NDKEvent | null = events.length > 0 ? pickBest() : null;
      const cached = lastPublished();
      if (cached && (!best || (cached.created_at ?? 0) > (best.created_at ?? 0))) best = cached;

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

    function lastPublished(): NDKEvent | undefined {
      const authors = filter.authors as string[] | undefined;
      const kinds = filter.kinds as number[] | undefined;
      return authors?.length === 1 && kinds?.length === 1 ? publishedCache.get(`${authors[0]}:${kinds[0]}`) : undefined;
    }

    function enough(): boolean {
      return events.length > 0 || !!lastPublished() || getEoseSeen() >= notFoundThreshold(totalRelays);
    }

    let slow = false;
    function checkEose() {
      if (getEoseSeen() >= totalRelays || (slow && enough())) finish();
    }

    const relaySet = NDKRelaySet.fromRelayUrls(relayUrls, ndk);
    const sub = ndk.subscribe(filter, { closeOnEose: false, relaySet });

    sub.on('event', (event: NDKEvent) => { events.push(event); });
    // Check EOSE on NDK's aggregate event (may fire early due to its own timeout;
    // only finishes if eosesSeen.size already matches all relays in our explicit list)
    sub.on('eose', checkEose);
    // Also poll in case per-relay EOSE arrives without triggering NDK's aggregate event
    const pollId = setInterval(checkEose, 100);

    const timer = setTimeout(() => {
      slow = true;
      checkEose();
      if (!settled) askSilentRelays();
    }, FETCH_TIMEOUT_MS);
    const slowTimer = setTimeout(finish, SLOW_TIMEOUT_MS);
  });
}
