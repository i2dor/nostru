import { beforeEach, describe, expect, it, vi } from 'vitest';

const disk: Record<string, unknown> = {};
vi.stubGlobal('chrome', { storage: { local: {
  get: vi.fn(async (key: string) => ({ [key]: disk[key] })),
  set: vi.fn(async (data: Record<string, unknown>) => { Object.assign(disk, structuredClone(data)); }),
} } });
vi.mock('../events/collect', () => ({ collect: vi.fn() }));

import type NDK from '@nostr-dev-kit/ndk';
import { MAKER } from '../feed/maker';
import { collect } from '../events/collect';
import { AWARD_KIND, WORN_KIND, addressOfBadge, badgesOf } from './badges';

const ndk = {} as NDK;
const ANA = 'ab'.repeat(32);
const award = { id: 'x', kind: AWARD_KIND, pubkey: MAKER, created_at: 100, tags: [['a', addressOfBadge('bug-hunter')], ['p', ANA]] };
const answer = (answered: number, ...events: unknown[]) => vi.mocked(collect).mockImplementation((_n, filters, _r, _t, onUpdate) => {
  const kinds = filters.flatMap(filter => filter.kinds as number[]);
  onUpdate({ events: (events as { kind: number }[]).filter(event => kinds.includes(event.kind)) as never[], answered, total: 3, done: true });
  return () => {};
});
const fresh = async () => { vi.resetModules(); return import('./store'); };

beforeEach(() => { for (const key of Object.keys(disk)) delete disk[key]; vi.clearAllMocks(); });

describe('loadBadges', () => {
  it('asks for all awards at once, then for the lists of those who have one', async () => {
    answer(2, award, { id: 'w', kind: WORN_KIND, pubkey: ANA, created_at: 200, tags: [] });
    const store = await fresh();
    const told = vi.fn();
    store.watchBadges(told);
    expect(await store.loadBadges(ndk, ['wss://one.example/'])).toBe(true);
    expect(collect).toHaveBeenCalledTimes(2);
    expect(vi.mocked(collect).mock.calls[0][1]).toEqual([{ kinds: [AWARD_KIND, 5], authors: [MAKER] }]);
    expect(vi.mocked(collect).mock.calls[1][1]).toEqual([{ kinds: [WORN_KIND], authors: [ANA] }]);
    expect(badgesOf(store.badgesNow(), ANA)[0].worn).toBe(false);
    expect(told).toHaveBeenCalled();
  });

  it('asks again only after a while, also after a restart, unless it has to know now', async () => {
    answer(2, award);
    await (await fresh()).loadBadges(ndk, []);
    vi.mocked(collect).mockClear();
    const store = await fresh();
    expect(await store.loadBadges(ndk, [])).toBe(true);
    expect(collect).not.toHaveBeenCalled();
    expect(badgesOf(store.badgesNow(), ANA)).toHaveLength(1);
    expect(await store.loadBadges(ndk, [], true)).toBe(true);
    expect(collect).toHaveBeenCalled();
  });

  it('keeps what it knew without a connection, and says so', async () => {
    answer(2, award);
    await (await fresh()).loadBadges(ndk, []);
    answer(0);
    const store = await fresh();
    expect(await store.loadBadges(ndk, [], true)).toBe(false);
    expect(badgesOf(store.badgesNow(), ANA)).toHaveLength(1);
  });

  it('does not write over what another window of Nostru learned meanwhile', async () => {
    const other = { ...award, id: 'y', created_at: 50 };
    answer(2, award);
    const first = await fresh();
    await first.loadBadges(ndk, []);
    const second = await fresh();
    await second.loadBadges(ndk, []);
    second.noteBadgeEvent({ ...other, tags: [['a', addressOfBadge('inner-circle')], ['p', ANA]] });
    await vi.waitFor(() => expect((disk['nostru:badges'] as { state: { awards: unknown[] } }).state.awards).toHaveLength(2));
    await first.loadBadges(ndk, [], true);
    expect(badgesOf(first.badgesNow(), ANA)).toHaveLength(2);
    expect((disk['nostru:badges'] as { state: { awards: unknown[] } }).state.awards).toHaveLength(2);
  });
});
