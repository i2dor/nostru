import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { clientOf, withClient } from './client';

const store: Record<string, unknown> = {};
beforeEach(() => {
  for (const key of Object.keys(store)) delete store[key];
  vi.stubGlobal('chrome', { storage: { local: { get: async (k: string) => (k in store ? { [k]: store[k] } : {}) } } });
});
afterEach(() => { vi.unstubAllGlobals(); });

describe('the app that a post was written in', () => {
  const from = (...tag: string[]) => clientOf({ tags: [['p', 'x'], ['client', ...tag]] });
  it('is the name in its tag, when it is one', () => {
    expect(from('Imwald')).toBe('Imwald');
    expect(from(' Two\n words ', '31990:abc:d', 'wss://r.test')).toBe('Two words');
    expect(clientOf({ tags: [['e', 'x']] })).toBeNull();
    for (const bad of ['', '  ', 'https://evil.test/app', '31990:abc:d', 'x'.repeat(31)]) expect(from(bad)).toBeNull();
    expect(from()).toBeNull();
  });

  it('is said of what people write in the open, and of nothing else', async () => {
    for (const kind of [1, 1111, 9802, 1068, 30023]) expect(await withClient(kind, [['t', 'a']])).toEqual([['t', 'a'], ['client', 'Nostru']]);
    for (const kind of [0, 3, 4, 5, 7, 13, 1018, 1059, 1311, 10002]) expect(await withClient(kind, [])).toEqual([]);
  });

  it('is said once, and not at all when the user does not want it or nothing can be read', async () => {
    expect(await withClient(1, [['client', 'Other']])).toEqual([['client', 'Other']]);
    store.settings = { nameApp: false };
    expect(await withClient(1, [])).toEqual([]);
    vi.stubGlobal('chrome', undefined);
    expect(await withClient(1, [])).toEqual([]);
  });
});
