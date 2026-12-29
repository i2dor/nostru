import { describe, it, expect } from 'vitest';
import type NDK from '@nostr-dev-kit/ndk';
import type { NDKEvent } from '@nostr-dev-kit/ndk';
import { collect, splitRequests, type CollectUpdate } from './collect';
import { globalFilters } from '../feed/wot';
import { searchState } from '../search/searchState';
import { onPublished, recordPublished } from './fetch';

const hex = (n: number) => n.toString(16).padStart(64, '0');
const wait = (ms: number) => new Promise(r => setTimeout(r, ms));
const RELAYS = ['wss://r1.example', 'wss://r2.example'];

interface FakeSub { eosesSeen: Set<number>; stopped: number; emit: (id: string) => void }

function fakeNdk() {
  const subs: FakeSub[] = [];
  const options: { relayUrls?: string[]; closeOnEose?: boolean }[] = [];
  const ndk = {
    subscribe: (_filters: unknown, opts: { relayUrls?: string[]; closeOnEose?: boolean }) => {
      const sub: FakeSub = { eosesSeen: new Set(), stopped: 0, emit: () => {} };
      subs.push(sub);
      options.push(opts);
      return Object.assign(sub, {
        on: (name: string, handler: (e: unknown) => void) => { if (name === 'event') sub.emit = id => handler({ id }); },
        stop: () => { sub.stopped++; },
      });
    },
  } as unknown as NDK;
  return { ndk, subs, options };
}

// plan: after how many ms, and what the relay sends then
function run(plan: [number, 'event' | 'eose'][], timeoutMs = 500) {
  const { ndk, subs, options } = fakeNdk();
  const seen: CollectUpdate[] = [];
  const stop = collect(ndk, [{ kinds: [1] }], RELAYS, timeoutMs, u => { seen.push(u); });
  plan.forEach(([ms, what], i) => setTimeout(() => { if (what === 'event') subs[0].emit(`e${i}`); else subs[0].eosesSeen.add(i); }, ms));
  return { seen, subs, options, stop, last: () => seen[seen.length - 1] };
}

describe('collect', () => {
  it('keeps the results after the time is up', async () => {
    const r = run([[20, 'event'], [40, 'eose']]);
    await wait(900);
    expect(r.seen.some(u => searchState(u) === 'no-answer')).toBe(false);
    expect(searchState(r.last())).toBe('results');
    expect(r.last().done).toBe(true);
    expect(r.subs[0].stopped).toBe(1);
  });

  it('tells silence from an empty answer', async () => {
    const silent = run([]);
    const empty = run([[20, 'eose'], [30, 'eose']], 5000);
    await wait(300);
    expect(searchState(silent.last() ?? null)).toBe('loading');
    await wait(500);
    expect(searchState(silent.last())).toBe('no-answer');
    expect(searchState(empty.last())).toBe('empty'); // well before its 5 s are over
  });

  it('sends nothing after stop, and asks exactly the given relays', async () => {
    const r = run([[200, 'event'], [220, 'eose']]);
    r.stop();
    await wait(700);
    expect(r.seen.length).toBe(0);
    expect(r.options[0].relayUrls).toEqual(RELAYS);
    expect(r.options[0].closeOnEose).toBe(false);
  });

  it('splits large requests, and ends only when each part was answered', async () => {
    const filters = globalFilters('wot', Array.from({ length: 2000 }, (_, i) => hex(i)), []) ?? [];
    const parts = splitRequests(filters);
    expect(parts.map(p => p.reduce((n, f) => n + (f.authors?.length ?? 0), 0))).toEqual([1000, 1000]);
    expect(parts.flat()).toEqual(filters);

    const { ndk, subs } = fakeNdk();
    const seen: CollectUpdate[] = [];
    collect(ndk, filters, ['wss://r1.example'], 5000, u => { seen.push(u); });
    expect(subs.length).toBe(2);
    subs[0].eosesSeen.add(1);
    await wait(400);
    expect(seen.some(u => u.done)).toBe(false);
    subs[1].eosesSeen.add(1);
    await wait(400);
    expect(seen[seen.length - 1].done).toBe(true);
    expect(subs.map(s => s.stopped)).toEqual([1, 1]);
  });
});

describe('onPublished', () => {
  it('tells of a newer list only, and only until it is turned off', () => {
    const got: [string, number][] = [];
    const off = onPublished((pubkey, kind) => { got.push([pubkey, kind]); });
    const list = (created_at: number) => ({ created_at, tags: [] }) as unknown as NDKEvent;
    recordPublished(hex(77), 3, list(10));
    recordPublished(hex(77), 3, list(5));
    off();
    recordPublished(hex(77), 3, list(20));
    expect(got).toEqual([[hex(77), 3]]);
  });
});
