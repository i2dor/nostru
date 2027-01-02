import { describe, it, expect, vi, beforeEach } from 'vitest';
import type { NostrEvent } from 'nostr-tools';
import type { DecryptedMessage } from './types';

const { listenForWraps, decrypt } = vi.hoisted(() => ({ listenForWraps: vi.fn(), decrypt: vi.fn() }));
vi.mock('./socket', () => ({ listenForWraps }));
vi.mock('./nip17', () => ({ decryptNip17GiftWrap: decrypt }));

import { countAmong, countNewMessages } from './notify';

const ME = 'a'.repeat(64);
const KEY = '1'.repeat(64);
let store: Record<string, unknown>;
let onRelays: Record<string, string[]>; // relay -> ids it holds

vi.stubGlobal('navigator', { locks: { request: (_: string, work: () => unknown) => work() } });
vi.stubGlobal('chrome', {
  storage: {
    local: {
      get: vi.fn(async (k: string) => ({ [k]: store[k] })),
      set: vi.fn(async (v: Record<string, unknown>) => { Object.assign(store, v); }),
    },
  },
});

describe('countNewMessages', () => {
  beforeEach(() => {
    store = {};
    onRelays = { 'wss://a.test': ['m1'] };
    listenForWraps.mockReset().mockImplementation((url: string, _pk: string, _key: unknown, _since: number,
      on: { onEvent: (e: NostrEvent) => void; onStored: () => void }) => {
      setTimeout(() => { for (const id of onRelays[url] ?? []) on.onEvent({ id } as NostrEvent); on.onStored(); }, 0);
      return () => {};
    });
    decrypt.mockReset().mockImplementation((wrap: NostrEvent) => ({ from: wrap.id.startsWith('mine') ? ME : wrap.id.startsWith('bad') ? 'blocked' : 'friend' }));
  });
  const count = (key: string | null = KEY, welcome?: (message: DecryptedMessage) => boolean) => countNewMessages(ME, key, ['wss://a.test/', 'wss://b.test', 'wss://c.test', 'wss://d.test'], new Set(['blocked']), welcome);

  it('stays quiet about what was there before the first look, then counts each message once', async () => {
    expect(await count()).toBe(0);
    onRelays['wss://a.test'].push('m2');
    onRelays['wss://b.test'] = ['m2', 'm3'];
    expect(await count()).toBe(2);
    expect(await count()).toBe(0);
  });

  it('looks two days back, because the dates are false, on three relays and on those for messages', async () => {
    store[`dmRelays:${ME}`] = ['wss://inbox.test'];
    await count();
    expect(listenForWraps.mock.calls.map(c => c[0] as string)).toEqual(['wss://inbox.test', 'wss://a.test', 'wss://b.test', 'wss://c.test']);
    expect(listenForWraps.mock.calls[0][3]).toBeLessThanOrEqual(Math.floor(Date.now() / 1000) - 2 * 24 * 3600);
  });

  it('leaves out own copies, blocked people and what is not a message', async () => {
    store[`dmSeen:${ME}`] = [];
    onRelays['wss://a.test'] = ['mine1', 'bad1', 'junk', 'ok1'];
    decrypt.mockImplementationOnce(() => ({ from: ME })).mockImplementationOnce(() => ({ from: 'blocked' })).mockImplementationOnce(() => null);
    expect(await count()).toBe(1);
  });

  it('stays quiet about strangers', async () => {
    store[`dmSeen:${ME}`] = [];
    onRelays['wss://a.test'] = ['ok1', 'x2'];
    decrypt.mockImplementationOnce(() => ({ from: 'friend' })).mockImplementationOnce(() => ({ from: 'stranger' }));
    expect(await count(KEY, message => message.from === 'friend')).toBe(1);
  });

  it('does not count a reaction as a message', async () => {
    store[`dmSeen:${ME}`] = [];
    onRelays['wss://a.test'] = ['r1', 'ok1'];
    decrypt.mockImplementationOnce(() => ({ from: 'friend', type: 'reaction' }));
    expect(await count()).toBe(1);
  });

  it('with the account locked counts what it did not see, but not the copies this Nostru sent', async () => {
    store[`dmSeen:${ME}`] = ['mine1'];
    onRelays['wss://a.test'] = ['mine1', 'm9'];
    expect(await count(null)).toBe(1);
    expect(decrypt).not.toHaveBeenCalled();
  });

  it('counts envelopes that came by themselves, once, but learns nothing from them before the first look', async () => {
    const among = () => countAmong([{ id: 'm9' } as NostrEvent], ME, KEY, new Set());
    expect(await among()).toBe(0);
    expect(store[`dmSeen:${ME}`]).toBeUndefined();
    await count();
    expect(await Promise.all([among(), among(), count()])).toEqual([1, 0, 0]);
  });
});
