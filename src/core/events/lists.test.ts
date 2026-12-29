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
import { publishRelayList, resetRelayList, publishMuteList, publishMessageRelays, publishMediaServers, ListNotFoundError, UncertainRelaysError } from './lists';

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

describe('publishMuteList (diff-based, B1)', () => {
  beforeEach(() => {
    vi.mocked(NDKEvent).mockClear();
    vi.mocked(fetchLatestEvent).mockClear();
  });

  it('adds pubkey without removing existing entries', async () => {
    const existing = [['p', 'existing-pubkey']];
    const ndk = makeNdk(foundResult(existing));
    await publishMuteList(ndk, 'add', 'new-pubkey');
    const ev = vi.mocked(NDKEvent).mock.results[0].value as { tags: string[][] };
    expect(ev.tags).toContainEqual(['p', 'existing-pubkey']);
    expect(ev.tags).toContainEqual(['p', 'new-pubkey']);
  });

  it('removes only the target pubkey', async () => {
    const existing = [['p', 'keep-pubkey'], ['p', 'remove-pubkey']];
    const ndk = makeNdk(foundResult(existing));
    await publishMuteList(ndk, 'remove', 'remove-pubkey');
    const ev = vi.mocked(NDKEvent).mock.results[0].value as { tags: string[][] };
    expect(ev.tags).toContainEqual(['p', 'keep-pubkey']);
    expect(ev.tags.some(t => t[1] === 'remove-pubkey')).toBe(false);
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
