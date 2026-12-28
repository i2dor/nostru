import { describe, it, expect, vi, beforeEach } from 'vitest';

const store: Record<string, unknown> = {};
vi.stubGlobal('chrome', {
  storage: {
    local: {
      get: vi.fn(async (key: string) => ({ [key]: store[key] })),
      set: vi.fn(async (obj: Record<string, unknown>) => { Object.assign(store, obj); }),
    },
  },
});

import { getWotCache, saveWotCache, WOT_VERSION } from './wot';
import { getWotEnabled, setWotEnabled } from './settings';
import { buildGlobalFilters } from '../feed/wot';

const TEST_PUBKEY = 'aaaa0000aaaa0000aaaa0000aaaa0000aaaa0000aaaa0000aaaa0000aaaa0000';

beforeEach(() => { Object.keys(store).forEach(k => delete store[k]); });

describe('wot store', () => {
  it('[2f-12] should use wot:<pubkey> as the storage key per account', async () => {
    const cache = { version: WOT_VERSION, entries: ['abc123'], timestamp: Date.now(), followsHash: '' };
    await saveWotCache(TEST_PUBKEY, cache);
    const loaded = await getWotCache(TEST_PUBKEY);
    expect(loaded).toEqual(cache);
    // Verify the storage key contains the pubkey
    expect(store[`wot:${TEST_PUBKEY}`]).toEqual(cache);
  });

  it('[2f-12] should isolate WoT caches by pubkey', async () => {
    const other = 'bbbb1111bbbb1111bbbb1111bbbb1111bbbb1111bbbb1111bbbb1111bbbb1111';
    const cache1 = { version: WOT_VERSION, entries: ['a'], timestamp: 1, followsHash: '' };
    const cache2 = { version: WOT_VERSION, entries: ['b'], timestamp: 2, followsHash: '' };
    await saveWotCache(TEST_PUBKEY, cache1);
    await saveWotCache(other, cache2);
    expect(await getWotCache(TEST_PUBKEY)).toEqual(cache1);
    expect(await getWotCache(other)).toEqual(cache2);
  });

  it('[2f-13] should create author-based filters for WoT entries', () => {
    const wotEntries = Array.from({ length: 300 }, (_, i) => i.toString(16).padStart(64, '0'));
    const filters = buildGlobalFilters(wotEntries);
    expect(filters.length).toBeGreaterThan(0);
    for (const f of filters) {
      expect(f.authors).toBeDefined();
      expect((f.authors as string[]).length).toBeGreaterThan(0);
      expect((f.authors as string[]).length).toBeLessThanOrEqual(250);
    }
  });

  it('[2f-13] should return a simple filter when no WoT entries', () => {
    const filters = buildGlobalFilters([]);
    expect(filters).toHaveLength(1);
    expect(filters[0].authors).toBeUndefined();
    expect(filters[0].kinds).toContain(1);
  });

  it('[2f-14] should return true as default for WoT enabled setting', async () => {
    const enabled = await getWotEnabled();
    expect(enabled).toBe(true);
  });

  it('[2f-14] should persist WoT enabled state', async () => {
    await setWotEnabled(false);
    expect(await getWotEnabled()).toBe(false);
    await setWotEnabled(true);
    expect(await getWotEnabled()).toBe(true);
  });
});
