import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { NostrEvent } from 'nostr-tools';
import { getOwnNewest, keepOwnNewest } from './ownNewest';

const ME = 'a'.repeat(64);
const local: Record<string, unknown> = {};
beforeEach(() => {
  for (const k of Object.keys(local)) delete local[k];
  vi.stubGlobal('chrome', { storage: { local: { get: async (k: string) => (k in local ? { [k]: local[k] } : {}), set: async (o: object) => { Object.assign(local, o); } } } });
  vi.stubGlobal('navigator', { locks: { request: (_: string, work: () => unknown) => work() } });
});
const list = (id: string, created_at: number, kind = 3): NostrEvent => ({ id, created_at, kind, pubkey: ME, tags: [['p', id]], content: '', sig: 's' });

describe('the newest own lists', () => {
  it('are never replaced by an older one', async () => {
    await keepOwnNewest(list('b', 200));
    await keepOwnNewest(list('a', 100));
    expect((await getOwnNewest(ME, 3))?.id).toBe('b');
    await keepOwnNewest(list('a', 200)); // of two with one date, relays keep the smaller number
    expect((await getOwnNewest(ME, 3))?.id).toBe('a');
    await keepOwnNewest(list('c', 300));
    expect((await getOwnNewest(ME, 3))?.id).toBe('c');
  });

  it('are kept one for each kind, and only of kinds that are replaced whole', async () => {
    await keepOwnNewest(list('a', 1, 10002));
    await keepOwnNewest(list('b', 1, 1));
    await keepOwnNewest(list('c', 1, 30023));
    expect(await getOwnNewest(ME, 10002)).toMatchObject({ id: 'a' });
    for (const kind of [1, 3, 30023]) expect(await getOwnNewest(ME, kind)).toBeUndefined();
  });
});
