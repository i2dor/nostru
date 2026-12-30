import { describe, it, expect, vi, beforeEach } from 'vitest';
import { NDKEvent, NDKRelayStatus } from '@nostr-dev-kit/ndk';
import type NDK from '@nostr-dev-kit/ndk';
import type { FetchResult } from './fetch';

vi.mock('@nostr-dev-kit/ndk');

vi.mock('./fetch', () => ({
  fetchLatestEvent: vi.fn(),
  recordPublished: vi.fn(),
}));

import { fetchLatestEvent } from './fetch';
import { closeOwnList, publishBookmarkList, publishPinList, publishRelayList, readOwnList, resetRelayList, publishMuteList, publishMessageRelays, publishMediaServers, ListNotFoundError, UncertainRelaysError } from './lists';

function makeNdk(fetchResult: FetchResult): NDK {
  const mockRelay = { status: NDKRelayStatus.CONNECTED };
  const mockPool = { relays: new Map([['wss://r.test', mockRelay]]) };
  const mockSigner = { user: vi.fn().mockResolvedValue({ pubkey: 'aa'.repeat(32) }) };

  vi.mocked(fetchLatestEvent).mockResolvedValue(fetchResult);

  vi.mocked(NDKEvent).mockImplementation((_ndk, props) => ({
    ...(props ?? {}),
    sign: vi.fn().mockResolvedValue(undefined),
    publish: vi.fn().mockResolvedValue(undefined),
  }) as unknown as NDKEvent);

  return { pool: mockPool, signer: mockSigner } as unknown as NDK;
}

function foundResult(tags: string[][], content = '', ts = 1000): FetchResult {
  return { status: 'found', event: { tags, content, created_at: ts } as unknown as NDKEvent };
}

describe('publishRelayList (diff-based, B1)', () => {
  beforeEach(() => {
    vi.mocked(NDKEvent).mockClear();
    vi.mocked(fetchLatestEvent).mockClear();
  });

  it('adds a new relay with correct read+write tag (no marker)', async () => {
    const ndk = makeNdk({ status: 'not_found', responded: 3, total: 4 });
    await publishRelayList(ndk, 'add', { url: 'wss://relay.damus.io', read: true, write: true }, { force: true });
    const ev = vi.mocked(NDKEvent).mock.results[0].value as { tags: string[][] };
    expect(ev.tags).toContainEqual(['r', 'wss://relay.damus.io']);
    expect(ev.tags.find(t => t[0] === 'r' && t[1] === 'wss://relay.damus.io')).toHaveLength(2);
  });

  it('adds a read-only relay with "read" marker', async () => {
    const ndk = makeNdk({ status: 'not_found', responded: 3, total: 4 });
    await publishRelayList(ndk, 'add', { url: 'wss://nos.lol', read: true, write: false }, { force: true });
    const ev = vi.mocked(NDKEvent).mock.results[0].value as { tags: string[][] };
    expect(ev.tags).toContainEqual(['r', 'wss://nos.lol', 'read']);
  });

  it('adds a write-only relay with "write" marker', async () => {
    const ndk = makeNdk({ status: 'not_found', responded: 3, total: 4 });
    await publishRelayList(ndk, 'add', { url: 'wss://nostr.wine', read: false, write: true }, { force: true });
    const ev = vi.mocked(NDKEvent).mock.results[0].value as { tags: string[][] };
    expect(ev.tags).toContainEqual(['r', 'wss://nostr.wine', 'write']);
  });

  it('preserves existing relay tags when adding a new one', async () => {
    const existing = [['r', 'wss://existing.relay'], ['r', 'wss://existing2.relay', 'read']];
    const ndk = makeNdk(foundResult(existing));
    await publishRelayList(ndk, 'add', { url: 'wss://new.relay', read: true, write: true });
    const ev = vi.mocked(NDKEvent).mock.results[0].value as { tags: string[][] };
    expect(ev.tags).toContainEqual(['r', 'wss://existing.relay']);
    expect(ev.tags).toContainEqual(['r', 'wss://existing2.relay', 'read']);
    expect(ev.tags).toContainEqual(['r', 'wss://new.relay']);
  });

  it('removes only the target relay, preserves others', async () => {
    const existing = [
      ['r', 'wss://keep.relay'],
      ['r', 'wss://remove.relay'],
      ['r', 'wss://also-keep.relay', 'read'],
    ];
    const ndk = makeNdk(foundResult(existing));
    await publishRelayList(ndk, 'remove', { url: 'wss://remove.relay', read: false, write: false });
    const ev = vi.mocked(NDKEvent).mock.results[0].value as { tags: string[][] };
    expect(ev.tags).toContainEqual(['r', 'wss://keep.relay']);
    expect(ev.tags).toContainEqual(['r', 'wss://also-keep.relay', 'read']);
    expect(ev.tags.some(t => t[1] === 'wss://remove.relay')).toBe(false);
  });

  it('throws ListNotFoundError when list does not exist (no force)', async () => {
    const ndk = makeNdk({ status: 'not_found', responded: 3, total: 4 });
    await expect(
      publishRelayList(ndk, 'add', { url: 'wss://r.io', read: true, write: true }),
    ).rejects.toBeInstanceOf(ListNotFoundError);
    expect(vi.mocked(NDKEvent).mock.results.length).toBe(0);
  });

  it('throws UncertainRelaysError when relays are uncertain', async () => {
    const ndk = makeNdk({ status: 'uncertain', responded: 1, total: 4 });
    await expect(
      publishRelayList(ndk, 'add', { url: 'wss://r.io', read: true, write: true }),
    ).rejects.toBeInstanceOf(UncertainRelaysError);
    expect(vi.mocked(NDKEvent).mock.results.length).toBe(0);
  });

  it('preserves content when list exists', async () => {
    const existing = [['r', 'wss://existing.relay']];
    const ndk = makeNdk(foundResult(existing, 'encrypted-mutes-here'));
    await publishRelayList(ndk, 'add', { url: 'wss://new.relay', read: true, write: true });
    const ev = vi.mocked(NDKEvent).mock.results[0].value as { content: string };
    expect(ev.content).toBe('encrypted-mutes-here');
  });
});

describe('resetRelayList (full replacement, B1)', () => {
  beforeEach(() => {
    vi.mocked(NDKEvent).mockClear();
    vi.mocked(fetchLatestEvent).mockClear();
  });

  it('publishes kind 10002 with all provided relays', async () => {
    const ndk = makeNdk({ status: 'not_found', responded: 3, total: 4 });
    await resetRelayList(ndk, [
      { url: 'wss://a.io', read: true, write: true },
      { url: 'wss://b.io', read: true, write: false },
      { url: 'wss://c.io', read: false, write: true },
    ]);
    const ev = vi.mocked(NDKEvent).mock.results[0].value as { kind: number; tags: string[][] };
    expect(ev.kind).toBe(10002);
    expect(ev.tags).toContainEqual(['r', 'wss://a.io']);
    expect(ev.tags).toContainEqual(['r', 'wss://b.io', 'read']);
    expect(ev.tags).toContainEqual(['r', 'wss://c.io', 'write']);
    expect(ev.tags).toHaveLength(3);
  });
});

describe('the lists that only the user can read', () => {
  const [ONE, TWO, THREE] = ['11', '22', '33'].map(x => x.repeat(32));
  const store: Record<string, unknown> = {};
  const ME = 'aa'.repeat(32);
  // Stands in for the encryption: what is in the content can be read back only with this
  const signed = (result: FetchResult): NDK => {
    const ndk = makeNdk(result);
    Object.assign(ndk.signer!, {
      encrypt: vi.fn(async (_to: unknown, text: string, scheme: string) => `${scheme}|${text}`),
      decrypt: vi.fn(async (_from: unknown, text: string, scheme: string) => {
        if (scheme === 'nip04') return text.replace('?iv=x', '');
        if (!text.startsWith('nip44|')) throw new Error('bad');
        return text.slice(6);
      }),
    });
    return ndk;
  };
  const sent = () => vi.mocked(NDKEvent).mock.results.map(r => r.value as { kind: number; tags: string[][]; content: string });

  beforeEach(() => {
    vi.mocked(NDKEvent).mockClear();
    vi.mocked(fetchLatestEvent).mockClear();
    for (const key of Object.keys(store)) delete store[key];
    vi.stubGlobal('chrome', { storage: { local: {
      get: async (keys: string | string[]) => Object.fromEntries([keys].flat().filter(k => k in store).map(k => [k, store[k]])),
      set: async (values: Record<string, unknown>) => { Object.assign(store, values); },
    } } });
  });

  it('adds someone out of sight, and leaves what is there', async () => {
    await publishMuteList(signed(foundResult([['p', ONE], ['alt', 'x']], `nip44|[["word","rain"]]`)), 'add', TWO);
    expect(sent()).toHaveLength(1);
    expect(sent()[0]).toMatchObject({ kind: 10000, tags: [['p', ONE], ['alt', 'x']], content: `nip44|[["word","rain"],["p","${TWO}"]]` });
  });

  it('starts a list only when the user says so', async () => {
    const nothing: FetchResult = { status: 'not_found', responded: 3, total: 4 };
    await expect(publishBookmarkList(signed(nothing), 'add', ONE)).rejects.toBeInstanceOf(ListNotFoundError);
    await publishBookmarkList(signed(nothing), 'remove', ONE);
    expect(sent()).toHaveLength(0);
    await publishBookmarkList(signed(nothing), 'add', ONE, { force: true });
    expect(sent()[0]).toMatchObject({ kind: 10003, tags: [], content: `nip44|[["e","${ONE}"]]` });
  });

  it('takes someone out of both parts', async () => {
    await publishMuteList(signed(foundResult([['p', ONE], ['p', TWO]], `nip44|[["p","${ONE}"],["p","${THREE}"]]`)), 'remove', ONE);
    expect(sent()[0]).toMatchObject({ tags: [['p', TWO]], content: `nip44|[["p","${THREE}"]]` });
    await publishMuteList(signed(foundResult([['p', ONE], ['p', TWO]], `nip44|[["p","${THREE}"]]`)), 'remove', ONE);
    expect(sent()[1]).toMatchObject({ tags: [['p', TWO]], content: `nip44|[["p","${THREE}"]]` });
    await publishMuteList(signed(foundResult([], `nip44|[["p","${THREE}"]]`)), 'remove', THREE);
    expect(sent()[2]).toMatchObject({ tags: [], content: '' });
  });

  it('publishes nothing when nothing changes', async () => {
    await publishMuteList(signed(foundResult([['p', ONE]])), 'add', ONE);
    await publishMuteList(signed(foundResult([], `nip44|[["p","${ONE}"]]`)), 'add', ONE);
    await publishMuteList(signed(foundResult([['p', ONE]])), 'remove', TWO);
    expect(sent()).toHaveLength(0);
  });

  it('changes nothing when it cannot read the private part', async () => {
    for (const content of ['nonsense', 'nip44|{}', 'nip44|[["p",7]]']) {
      await expect(publishMuteList(signed(foundResult([['p', ONE]], content)), 'add', TWO)).rejects.toThrow('nothing was changed');
      await expect(closeOwnList(signed(foundResult([['p', ONE]], content)), 'mutes')).rejects.toThrow('nothing was changed');
    }
    expect(sent()).toHaveLength(0);
  });

  it('reads the old encryption and writes the new one', async () => {
    await publishMuteList(signed(foundResult([], `[["p","${ONE}"]]?iv=x`)), 'add', TWO);
    expect(sent()[0].content).toBe(`nip44|[["p","${ONE}"],["p","${TWO}"]]`);
  });

  it('closes what is open', async () => {
    await closeOwnList(signed(foundResult([['p', ONE], ['p', TWO], ['word', 'rain'], ['alt', 'x']], `nip44|[["p","${ONE}"]]`)), 'mutes');
    expect(sent()[0]).toMatchObject({ kind: 10000, tags: [['alt', 'x']], content: `nip44|[["p","${ONE}"],["p","${TWO}"],["word","rain"]]` });
    expect(store[`nostru:ownMutes:${ME}`]).toMatchObject({ items: [ONE, TWO], open: 0 });
    await closeOwnList(signed(foundResult([['alt', 'x']], '')), 'mutes');
    expect(sent()).toHaveLength(1);
  });

  it('brings here what another app changed, and only that', async () => {
    const list = (id: string, at: number, open: string[], hidden: string[]): FetchResult => ({
      status: 'found',
      event: { id, created_at: at, tags: open.map(p => ['p', p]), content: hidden.length ? `nip44|${JSON.stringify(hidden.map(p => ['p', p]))}` : '' } as unknown as NDKEvent,
    });
    store[`mutes:${ME}`] = [THREE];
    await readOwnList(signed(list('a', 100, [ONE], [TWO])), 'mutes');
    expect(store[`mutes:${ME}`]).toEqual([THREE, ONE, TWO]);
    expect(store[`nostru:ownMutes:${ME}`]).toEqual({ id: 'a', at: 100, items: [ONE, TWO], open: 1 });
    await readOwnList(signed(list('b', 200, [], [TWO])), 'mutes');
    expect(store[`mutes:${ME}`]).toEqual([THREE, TWO]);
    await readOwnList(signed(list('c', 150, [ONE], [])), 'mutes'); // an older one
    expect(store[`mutes:${ME}`]).toEqual([THREE, TWO]);
    await readOwnList(signed({ status: 'uncertain', responded: 1, total: 4 }), 'mutes');
    expect(store[`mutes:${ME}`]).toEqual([THREE, TWO]);
  });
});

describe('publishPinList', () => {
  it('adds and takes out, in the open', async () => {
    vi.mocked(NDKEvent).mockClear();
    await publishPinList(makeNdk(foundResult([['e', 'a']], 'c')), 'add', 'b');
    await publishPinList(makeNdk(foundResult([['e', 'a'], ['e', 'b']])), 'remove', 'a');
    await publishPinList(makeNdk(foundResult([['e', 'a']])), 'add', 'a');
    await publishPinList(makeNdk({ status: 'not_found', responded: 3, total: 4 }), 'remove', 'a');
    const sent = vi.mocked(NDKEvent).mock.results.map(r => r.value as { tags: string[][]; content: string });
    expect(sent.map(e => e.tags)).toEqual([[['e', 'a'], ['e', 'b']], [['e', 'b']]]);
    expect(sent[0].content).toBe('c');
  });
});

describe('publishMessageRelays (NIP-17, kind 10050)', () => {
  beforeEach(() => {
    vi.mocked(NDKEvent).mockClear();
    vi.mocked(fetchLatestEvent).mockClear();
  });

  it('starts a list, or replaces the relays and keeps the rest of an existing one', async () => {
    await publishMessageRelays(makeNdk({ status: 'not_found', responded: 3, total: 4 }), ['wss://a.test']);
    await publishMessageRelays(makeNdk(foundResult([['relay', 'wss://old.test'], ['alt', 'x']], 'c', 9_000_000_000)), ['wss://b.test']);
    const [first, second] = vi.mocked(NDKEvent).mock.results.map(r => r.value as { kind: number; tags: string[][]; content: string; created_at: number });
    expect(first).toMatchObject({ kind: 10050, tags: [['relay', 'wss://a.test']] });
    expect(second).toMatchObject({ tags: [['relay', 'wss://b.test'], ['alt', 'x']], content: 'c', created_at: 9_000_000_001 });
  });

  it('publishes nothing when too few relays answered', async () => {
    const ndk = makeNdk({ status: 'uncertain', responded: 1, total: 6 });
    await expect(publishMessageRelays(ndk, ['wss://a.test'])).rejects.toBeInstanceOf(UncertainRelaysError);
    expect(NDKEvent).not.toHaveBeenCalled();
  });

  it('keeps the list of picture servers in the same way (BUD-03, kind 10063)', async () => {
    await publishMediaServers(makeNdk(foundResult([['server', 'https://old.test'], ['alt', 'x']])), ['https://a.test', 'https://b.test']);
    const event = vi.mocked(NDKEvent).mock.results[0].value as { kind: number; tags: string[][] };
    expect(event).toMatchObject({ kind: 10063, tags: [['server', 'https://a.test'], ['server', 'https://b.test'], ['alt', 'x']] });
  });
});
