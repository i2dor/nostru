import { describe, it, expect, vi, beforeEach } from 'vitest';

const store: Record<string, unknown> = {};
vi.stubGlobal('chrome', {
  storage: {
    local: {
      get: vi.fn(async (key: string) => ({ [key]: store[key] })),
      set: vi.fn(async (data: Record<string, unknown>) => { Object.assign(store, data); }),
    },
  },
});
vi.mock('../events/collect', () => ({ collect: vi.fn() }));

import type NDK from '@nostr-dev-kit/ndk';
import { collect } from '../events/collect';
import { MAKER, RECOMMENDED, WELL_KNOWN, choosePeople, loadPopular, pickRandom, rankPopular } from './popular';

const key = (n: number) => n.toString(16).padStart(64, '0');
const answer = (events: unknown[]) => vi.mocked(collect).mockImplementation((_n, _f, _r, _t, onUpdate) => {
  onUpdate({ events: events as never[], answered: 1, total: 1, done: true });
  return () => {};
});
const list = (owner: string, follows: string[]) => ({ pubkey: owner, created_at: 1, tags: follows.map(pk => ['p', pk]) });

beforeEach(() => { for (const k of Object.keys(store)) delete store[k]; vi.clearAllMocks(); });

describe('the fixed accounts', () => {
  it('are valid, different keys', () => {
    const all = [MAKER, ...RECOMMENDED, ...WELL_KNOWN];
    for (const pk of all) expect(pk).toMatch(/^[0-9a-f]{64}$/);
    expect(new Set(all).size).toBe(all.length);
  });
});

describe('rankPopular', () => {
  it('keeps accounts that at least three follow, most followed first', () => {
    const [a, b, c] = [key(1), key(2), key(3)];
    const lists = new Map([['w1', [a, b, c]], ['w2', [a, b, a]], ['w3', [a, b]], ['w4', [b, c]]]);
    expect(rankPopular(lists)).toEqual([b, a]);
  });
});

describe('loadPopular', () => {
  const many = Array.from({ length: 40 }, (_, i) => key(i + 1));

  it('asks the relays once a day', async () => {
    answer(WELL_KNOWN.slice(0, 3).map(w => list(w, many)));
    expect(await loadPopular({} as NDK, ['wss://a'])).toHaveLength(40);
    expect(await loadPopular({} as NDK, ['wss://a'])).toHaveLength(40);
    expect(collect).toHaveBeenCalledTimes(1);
  });

  it('gives the well-known people when the relays do not answer, and asks again next time', async () => {
    answer([]);
    expect(await loadPopular({} as NDK, ['wss://a'])).toEqual(WELL_KNOWN);
    expect(store).toEqual({});
  });
});

describe('pickRandom', () => {
  it('takes different items, never more than there are', () => {
    const picked = pickRandom([1, 2, 3, 4, 5], 3);
    expect(new Set(picked).size).toBe(3);
    expect(pickRandom([1, 2], 5).sort()).toEqual([1, 2]);
    expect(pickRandom([1, 2, 3], 2, () => 0)).toEqual([1, 2]);
    expect(pickRandom([1, 2, 3], 2, () => 0.99)).toEqual([3, 2]);
  });
});

describe('choosePeople', () => {
  const [a, b, c, d] = [key(1), key(2), key(3), key(4)];
  const profile = (pubkey: string, content: unknown, created_at = 1) => ({ kind: 0, pubkey, created_at, content: JSON.stringify(content) });

  it('uses the newest profile and puts people who posted lately first', () => {
    const events = [
      profile(a, { name: 'old' }, 1), profile(a, { name: 'x', display_name: 'Ann', about: ' hi ', picture: 'https://a.test/p.png' }, 2),
      profile(b, { name: 'Bob', picture: 'javascript:alert(1)' }),
      { kind: 1, pubkey: b, created_at: 5, content: 'hello' },
    ];
    expect(choosePeople(events, [a, b], 10)).toEqual([
      { pubkey: b, name: 'Bob', about: '', picture: undefined },
      { pubkey: a, name: 'Ann', about: 'hi', picture: 'https://a.test/p.png' },
    ]);
    expect(choosePeople(events, [a, b], 1).map(p => p.pubkey)).toEqual([b]);
  });

  it('leaves out people without a readable profile or name', () => {
    const events = [{ kind: 0, pubkey: a, content: '{bad' }, profile(b, null), profile(c, { name: 5 })];
    expect(choosePeople(events, [a, b, c, d], 10)).toEqual([]);
  });
});
