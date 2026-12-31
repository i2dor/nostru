import type { NDKFilter } from '@nostr-dev-kit/ndk';
import { verifyEvent, type NostrEvent } from 'nostr-tools';

// Who follows somebody stands in the lists of the followers, one event each, often of 50 KB and more. For a popular
// account that is hundreds of MB, and all else waits behind it on the same connection. So the relays count them
// (NIP-45), and the lists come a page at a time when someone opens them. Both on a connection of their own.

const COUNT_WAIT_MS = 10_000;
const PAGE_WAIT_MS = 15_000;
const AUTHORS_AT_ONCE = 1000; // 67 KB, many relays drop a message over 128 KB
export const FOLLOWERS_PAGE = 100;

// One request for all followers, or some for those among the given people
export function followerFilters(pubkey: string, among?: string[]): NDKFilter[] {
  if (!among) return [{ kinds: [3], '#p': [pubkey] }];
  const out: NDKFilter[] = [];
  for (let i = 0; i < among.length; i += AUTHORS_AT_ONCE) out.push({ kinds: [3], '#p': [pubkey], authors: among.slice(i, i + AUTHORS_AT_ONCE) });
  return out;
}

// Sends these requests on a new connection. `onEnd` comes once: when `onMessage` says so, or the relay is gone or slow.
function talk(
  url: string, requests: [type: string, id: string, filter: NDKFilter][], waitMs: number,
  onMessage: (type: string, id: string, what: unknown) => boolean, onEnd: (answered: boolean) => void,
): () => void {
  let over = false;
  let ws: WebSocket | undefined;
  const stop = () => {
    over = true;
    clearTimeout(timer);
    try { ws?.close(); } catch { /* already closed */ }
  };
  const end = (answered: boolean) => {
    if (over) return;
    stop();
    onEnd(answered);
  };
  const timer = setTimeout(() => end(false), waitMs);
  try {
    ws = new WebSocket(url);
    const socket = ws;
    socket.onopen = () => { if (!over) for (const request of requests) socket.send(JSON.stringify(request)); };
    socket.onmessage = message => {
      if (over) return;
      let done = false;
      try {
        const [type, id, what] = JSON.parse(message.data as string) as [string, string, unknown];
        done = onMessage(type, id, what);
      } catch { /* ignore malformed */ }
      if (done) end(true);
    };
    socket.onclose = () => end(false);
    socket.onerror = () => end(false);
  } catch {
    setTimeout(() => end(false), 0); // not a valid address
  }
  return stop;
}

const newId = () => `f${Math.random().toString(36).slice(2, 10)}`;

// How many events each filter finds at this relay. null where it does not count.
export function countAt(url: string, filters: NDKFilter[], onCounts: (counts: (number | null)[]) => void): () => void {
  const ids = filters.map(newId);
  const counts: (number | null)[] = filters.map(() => null);
  const open = new Set(ids);
  return talk(url, filters.map((filter, i) => ['COUNT', ids[i], filter]), COUNT_WAIT_MS, (type, id, what) => {
    if (!open.has(id) || (type !== 'COUNT' && type !== 'CLOSED')) return false;
    open.delete(id);
    const count = type === 'COUNT' ? (what as { count?: unknown } | null)?.count : null;
    if (typeof count === 'number' && Number.isSafeInteger(count) && count >= 0) counts[ids.indexOf(id)] = count;
    return open.size === 0;
  }, () => onCounts(counts));
}

export interface Follower { pubkey: string; at: number }

// Followers whose lists this relay has, the newest lists first. `onEnd(true)` when it sent all that it has for the filter.
export function askFollowers(url: string, filter: NDKFilter, onFollower: (follower: Follower) => void, onEnd: (answered: boolean) => void): () => void {
  const id = newId();
  const who = filter['#p']![0];
  return talk(url, [['REQ', id, filter]], PAGE_WAIT_MS, (type, subId, what) => {
    if (subId !== id) return false;
    if (type === 'EVENT') {
      const event = what as NostrEvent;
      const asked = event.kind === 3 && event.tags.some(t => t[0] === 'p' && t[1] === who) && (!filter.authors || filter.authors.includes(event.pubkey));
      if (asked && verifyEvent(event)) onFollower({ pubkey: event.pubkey, at: event.created_at });
    }
    return type === 'EOSE' || type === 'CLOSED';
  }, onEnd);
}

interface Place { url: string; filter: NDKFilter; until?: number }

// Goes through the followers page by page: one relay to its end, then what the next one has besides
export class FollowerPages {
  readonly found: string[] = [];
  private readonly seen = new Set<string>();
  private readonly places: Place[];

  constructor(relays: string[], filters: NDKFilter[]) {
    this.places = relays.flatMap(url => filters.map(filter => ({ url, filter })));
  }

  get over(): boolean { return this.places.length === 0; }

  // Until there is a page of new ones or nobody left to ask. Returns a function that ends it.
  more(onChange: () => void, onDone: () => void): () => void {
    const wanted = this.found.length + FOLLOWERS_PAGE;
    let stop = () => {};
    let gone = false;
    const next = () => {
      const place = this.places[0];
      if (gone) return;
      if (!place || this.found.length >= wanted) { onDone(); return; }
      let got = 0;
      let oldest = place.until ?? Infinity;
      const before = place.until;
      stop = askFollowers(place.url, { ...place.filter, limit: FOLLOWERS_PAGE, ...(before === undefined ? {} : { until: before }) }, follower => {
        got++;
        oldest = Math.min(oldest, follower.at);
        if (this.seen.has(follower.pubkey)) return;
        this.seen.add(follower.pubkey);
        this.found.push(follower.pubkey);
        onChange();
      }, () => {
        // it has no more, or it would only send the same page again
        if (got === 0 || oldest === before) this.places.shift();
        else place.until = oldest;
        next();
      });
    };
    next();
    return () => { gone = true; stop(); };
  }
}
