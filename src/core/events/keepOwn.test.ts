import { beforeEach, describe, expect, it, vi } from 'vitest';
import type NDK from '@nostr-dev-kit/ndk';
import type { FetchResult } from './fetch';

const { look, send } = vi.hoisted(() => ({ look: vi.fn(), send: vi.fn(async () => {}) }));
vi.mock('./fetch', () => ({ fetchLatestEvent: look }));
vi.mock('./publish', () => ({ sendTo: send }));
vi.mock('../store/relays', () => ({ getSavedRelays: async () => [{ url: 'wss://a.test', read: true, write: true }, { url: 'wss://b.test', read: true, write: false }, { url: 'wss://c.test', read: false, write: true }] }));
import { broughtKey, keepOwn } from './keepOwn';

const ME = 'a'.repeat(64);
const DAY = 24 * 3600 * 1000;
const ndk = {} as NDK;
const local: Record<string, unknown> = {};
const answers = (by: Record<number, object>) => look.mockImplementation(async (_: NDK, { kinds }: { kinds: number[] }) => by[kinds[0]] as FetchResult);
const none = { status: 'not_found', responded: 2, total: 2 };
const event = { id: 'x', sig: 's' };

beforeEach(() => {
  vi.clearAllMocks();
  for (const k of Object.keys(local)) delete local[k];
  vi.stubGlobal('chrome', { storage: { local: {
    get: async (k: string) => (k in local ? { [k]: local[k] } : {}),
    set: async (o: object) => { Object.assign(local, o); },
    remove: async (k: string) => { delete local[k]; },
  } } });
});

describe('the own profile and lists', () => {
  it('go once a day to every relay that the user writes to, as they are', async () => {
    answers({ 0: { status: 'found', event }, 3: none, 10002: none });
    await keepOwn(ndk, ME, 10 * DAY);
    await keepOwn(ndk, ME, 10 * DAY + 1000);
    expect(send.mock.calls).toEqual([[ndk, event, ['wss://a.test', 'wss://c.test']]]);
    await keepOwn(ndk, ME, 11 * DAY);
    expect(send).toHaveBeenCalledTimes(2);
  });

  it('do not come back by themselves when no relay has them any more', async () => {
    answers({ 0: { status: 'found', event, onlyHere: true }, 3: none, 10002: none });
    await keepOwn(ndk, ME, DAY);
    expect(send).not.toHaveBeenCalled();
  });

  it('are looked at again soon when too few relays answered, and after a clock that was ahead', async () => {
    answers({ 0: none, 3: { status: 'uncertain', responded: 0, total: 2 }, 10002: none });
    await keepOwn(ndk, ME, DAY);
    expect(broughtKey(ME) in local).toBe(false);
    local[broughtKey(ME)] = 900 * DAY;
    answers({ 0: none, 3: none, 10002: none });
    await keepOwn(ndk, ME, DAY);
    expect(local[broughtKey(ME)]).toBe(DAY);
  });

  it('wait for tomorrow when no relay takes them', async () => {
    send.mockRejectedValueOnce(new Error('no'));
    answers({ 0: { status: 'found', event }, 3: { status: 'found', event }, 10002: none });
    await keepOwn(ndk, ME, DAY);
    expect(send).toHaveBeenCalledTimes(2);
  });
});
