import NDK, { NDKSubscriptionCacheUsage, type NDKEvent, type NDKFilter } from '@nostr-dev-kit/ndk';

export interface CollectUpdate { events: NDKEvent[]; answered: number; total: number; done: boolean }

// Many relays drop a message over 128 KB. 1000 keys are about 67 KB.
const MAX_AUTHORS_PER_REQ = 1000;

export function splitRequests(filters: NDKFilter[]): NDKFilter[][] {
  const out: NDKFilter[][] = [];
  let authors = 0;
  for (const f of filters) {
    const n = f.authors?.length ?? 0;
    if (out.length === 0 || authors + n > MAX_AUTHORS_PER_REQ) { out.push([]); authors = 0; }
    out[out.length - 1].push(f);
    authors += n;
  }
  return out;
}

// Asks exactly these relays. Ends when all of them answered, or after timeoutMs.
// Counts EOSE per relay (sub.eosesSeen). The 'eose' event is not used: NDK can emit it early or never.
export function collect(
  ndk: NDK, filters: NDKFilter[], relayUrls: string[], timeoutMs: number,
  onUpdate: (u: CollectUpdate) => void,
): () => void {
  const found = new Map<string, NDKEvent>();
  const total = relayUrls.length;
  const subs = splitRequests(filters).map(part => ndk.subscribe(part, {
    closeOnEose: false, groupable: false, relayUrls, cacheUsage: NDKSubscriptionCacheUsage.ONLY_RELAY,
  }));
  const count = () => Math.min(...subs.map(s => s.eosesSeen.size));
  let over = false;
  let last = '';
  const stop = () => {
    if (over) return;
    over = true;
    clearInterval(tick);
    clearTimeout(timer);
    for (const s of subs) s.stop();
  };
  const report = (done: boolean) => {
    if (over) return;
    const answered = count();
    const key = `${found.size}:${answered}:${done}`;
    if (key === last) return;
    last = key;
    if (done) stop();
    onUpdate({ events: Array.from(found.values()), answered, total, done });
  };
  for (const s of subs) s.on('event', (ev: NDKEvent) => { found.set(ev.id, ev); });
  const tick = setInterval(() => report(count() >= total), 150);
  const timer = setTimeout(() => report(true), timeoutMs);
  return stop;
}
