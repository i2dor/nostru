import { describe, it, expect } from 'vitest';
import { WOT_MAX, collectFollowLists, computeWot, globalFilters, globalMode, isWotDefinitive, thirdCircleSources } from './wot';
import { WOT_VERSION, hashFollows, isWotStale } from '../store/wot';

const hex = (n: number) => n.toString(16).padStart(64, '0');
const none = new Set<string>();

describe('the network around the user', () => {
  it('holds the user, then everyone they follow, then the others up to the limit', () => {
    const follows = Array.from({ length: 50 }, (_, i) => hex(100 + i));
    const lists = new Map(follows.map((f, i): [string, string[]] => [f, Array.from({ length: 300 }, (_, k) => hex(10000 + i * 200 + k))]));
    const network = computeWot(hex(1), follows, lists, none, none);
    expect(network.length).toBe(WOT_MAX);
    expect(network[0]).toBe(hex(1));
    expect(new Set(network.slice(1, 51))).toEqual(new Set(follows));
  });

  it('survives wrong and repeated keys in the lists of others', () => {
    const lists = new Map([[hex(2), ['', 'npub1x', hex(3), hex(3), hex(171).toUpperCase()]]]);
    expect(computeWot(hex(1), [hex(2), 'npub1x'], lists, none, none)).toEqual([hex(1), hex(2), hex(3), hex(171)]);
    const newest = collectFollowLists([
      { pubkey: hex(2), created_at: 20, tags: [['p', hex(5)], ['p', 'wrong']] },
      { pubkey: hex(2), created_at: 10, tags: [['p', hex(6)]] },
    ] as Parameters<typeof collectFollowLists>[0]);
    expect(Array.from(newest)).toEqual([[hex(2), [hex(5)]]]);
  });

  it('takes the third circle only from two followers or more, and never someone muted', () => {
    const lists = new Map([[hex(2), [hex(10), hex(11), hex(12)]]]);
    const further = new Map([[hex(10), [hex(20), hex(21), hex(2), hex(1)]], [hex(11), [hex(20), 'wrong']], [hex(99), [hex(21)]]]);
    expect(computeWot(hex(1), [hex(2)], lists, none, none, further)).toEqual([1, 2, 10, 11, 12, 20].map(hex));
    expect(computeWot(hex(1), [hex(2)], lists, new Set([hex(20)]), none, further).includes(hex(20))).toBe(false);
  });

  it('asks at most 200 people for the third circle, and nobody when the network is full', () => {
    const near = [hex(1), hex(2), ...Array.from({ length: 500 }, (_, i) => hex(100 + i))];
    const sources = thirdCircleSources(hex(1), [hex(2)], near);
    expect([sources.length, sources[0], sources.includes(hex(2))]).toEqual([200, hex(100), false]);
    expect(thirdCircleSources(hex(1), [hex(2)], Array.from({ length: WOT_MAX }, (_, i) => hex(i)))).toEqual([]);
  });

  it('is saved only when at least half of the lists came, and is built again after a day or a change', () => {
    expect([isWotDefinitive(4, 10), isWotDefinitive(5, 10), isWotDefinitive(0, 0)]).toEqual([false, true, false]);
    const saved = { version: WOT_VERSION, entries: [hex(1)], timestamp: Date.now(), followsHash: hashFollows([hex(2)]) };
    expect(isWotStale(saved, [hex(2)])).toBe(false);
    expect(isWotStale(saved, [hex(2), hex(3)])).toBe(true);
    expect(isWotStale({ ...saved, timestamp: Date.now() - 25 * 3600 * 1000 }, [hex(2)])).toBe(true);
    expect(isWotStale({ ...saved, version: undefined } as unknown as typeof saved, [hex(2)])).toBe(true);
  });
});

describe('the Global feed', () => {
  const ready = { enabled: true, showAll: false, follows: [hex(2)] as string[] | null, uncertain: false, building: false, entries: [hex(1), hex(2)] };

  it('knows what to show at each moment', () => {
    expect(globalMode(ready)).toBe('wot');
    expect(globalMode({ ...ready, building: true })).toBe('building');
    expect(globalMode({ ...ready, entries: [] })).toBe('loading');
    expect(globalMode({ ...ready, follows: null })).toBe('loading');
    expect(globalMode({ ...ready, follows: null, uncertain: true })).toBe('retry');
    expect(globalMode({ ...ready, follows: [], entries: [] })).toBe('no-follows');
    expect(globalMode({ ...ready, showAll: true })).toBe('all');
    expect(globalMode({ ...ready, enabled: false })).toBe('all');
  });

  it('asks for unfiltered posts only when the user turned the filter off', () => {
    expect(globalFilters('loading', [], [])).toBe(null);
    expect(globalFilters('retry', [], [])).toBe(null);
    expect(globalFilters('building', ready.entries, [])?.[0].authors).toEqual(ready.entries);
    expect(globalFilters('all', ready.entries, [])?.[0].authors).toBe(undefined);
    expect(globalFilters('wot', ready.entries, [], [30023])?.[0]).toMatchObject({ kinds: [30023], authors: ready.entries });
    expect(globalFilters('all', ready.entries, [], [30023])).toEqual([{ kinds: [30023], limit: 50 }]);
    const large = globalFilters('wot', Array.from({ length: 1200 }, (_, i) => hex(i)), []) ?? [];
    expect(large.map(f => f.authors?.length)).toEqual([250, 250, 250, 250, 200]);
  });
});
