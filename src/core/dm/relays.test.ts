import { describe, it, expect, vi, beforeEach } from 'vitest';
import type NDK from '@nostr-dev-kit/ndk';
import type { NostrEvent } from 'nostr-tools';
import type { DecryptedMessage, DmProtocol } from './types';

const { fetchLatestEvent, askRelay } = vi.hoisted(() => ({ fetchLatestEvent: vi.fn(), askRelay: vi.fn() }));
vi.mock('../events/fetch', () => ({ fetchLatestEvent, onPublished: vi.fn() }));
vi.mock('../events/askRelay', () => ({ askRelay }));

import { choosePath, findMessageRelays, firstPicks, forgetMessageRelays, relaysIn, safeRelay } from './relays';

const PEER = 'b'.repeat(64);
const ME = 'a'.repeat(64);

describe('firstPicks', () => {
  it('ticks the free relays first, then others, and only connected ones', () => {
    const mine = ['wss://paid.example.com', 'wss://more.example.com', 'wss://relay.damus.io', 'wss://nos.lol', 'wss://relay.primal.net'];
    const up = new Set<string | null>(mine.filter(url => url !== 'wss://nos.lol'));
    expect(firstPicks(mine, up)).toEqual(['wss://relay.damus.io', 'wss://relay.primal.net', 'wss://paid.example.com']);
    expect(firstPicks(mine, new Set())).toEqual([]);
  });
});

describe('safeRelay', () => {
  it('takes only secure addresses on the internet', () => {
    expect(safeRelay('wss://relay.damus.io/')).toBe('wss://relay.damus.io');
    expect(safeRelay('wss://inbox.example.com/path')).toBe('wss://inbox.example.com/path');
    for (const bad of [undefined, '', 'x', 'ws://relay.damus.io', 'https://relay.damus.io', 'wss://localhost', 'wss://192.168.1.1', 'wss://[::1]',
      'wss://router.local', 'wss://a.localhost', 'wss://u:p@relay.damus.io']) expect(safeRelay(bad)).toBeNull();
  });
});

describe('relaysIn', () => {
  it('reads the relay tags once each, and not more than five', () => {
    expect(relaysIn([['relay', 'wss://a.test/'], ['relay', 'wss://a.test'], ['r', 'wss://b.test'], ['relay', 'ws://c.test']])).toEqual(['wss://a.test']);
    expect(relaysIn(Array.from({ length: 9 }, (_, i) => ['relay', `wss://r${i}.test`]))).toHaveLength(5);
  });
});

describe('findMessageRelays', () => {
  const ndk = { pool: { relays: new Map([['wss://shared.test/', { url: 'wss://shared.test/' }]]) } } as unknown as NDK;
  const missing = { status: 'not_found', responded: 3, total: 4 };
  const found = (tags: string[][]) => ({ status: 'found', event: { tags, created_at: 1 } });
  const answers = (messages: unknown, general: unknown) => {
    fetchLatestEvent.mockImplementation(async (_: NDK, filter: { kinds: number[] }) => (filter.kinds[0] === 10050 ? messages : general));
  };
  beforeEach(() => {
    vi.clearAllMocks();
    forgetMessageRelays(PEER);
    askRelay.mockReturnValue(() => {});
  });

  it('gives the list, and where they read', async () => {
    answers(found([['relay', 'wss://inbox.test']]), found([['r', 'wss://both.test'], ['r', 'wss://out.test', 'write'], ['r', 'wss://in.test', 'read']]));
    expect(await findMessageRelays(ndk, PEER)).toEqual({ list: ['wss://inbox.test'], reads: ['wss://both.test', 'wss://in.test'] });
    expect(askRelay).not.toHaveBeenCalled();
    await findMessageRelays(ndk, PEER);
    expect(fetchLatestEvent).toHaveBeenCalledTimes(2); // the second time comes from memory
  });

  it('asks the relays they write to when ours have no list', async () => {
    answers(missing, found([['r', 'wss://shared.test'], ['r', 'wss://out.test', 'write']]));
    askRelay.mockImplementation((url: string, question: unknown, onEvent: (e: NostrEvent) => void, onAnswered: () => void) => {
      expect(url).toBe('wss://out.test');
      expect(question).toEqual({ kinds: [10050], authors: [PEER] });
      setTimeout(() => { onEvent({ tags: [['relay', 'wss://inbox.test']], created_at: 5 } as unknown as NostrEvent); onAnswered(); }, 0);
      return () => {};
    });
    expect((await findMessageRelays(ndk, PEER)).list).toEqual(['wss://inbox.test']);
  });

  it('does not say that there is no list when nobody could tell', async () => {
    answers({ status: 'uncertain', responded: 1, total: 6 }, missing);
    expect((await findMessageRelays(ndk, PEER)).list).toBe('uncertain');
    answers(missing, missing);
    expect((await findMessageRelays(ndk, PEER)).list).toBe('none');
    forgetMessageRelays(PEER);
    answers(found([]), missing);
    expect((await findMessageRelays(ndk, PEER)).list).toBe('none');
  });

  it('stays unsure when their own relays are silent', async () => {
    vi.useFakeTimers();
    answers(missing, found([['r', 'wss://out.test']]));
    const result = findMessageRelays(ndk, PEER);
    await vi.advanceTimersByTimeAsync(6000);
    expect((await result).list).toBe('uncertain');
    vi.useRealTimers();
  });
});

describe('choosePath', () => {
  const list = ['wss://inbox.test'];
  const talk = (...lines: [string, DmProtocol][]) => lines.map(([from, protocol], i) => ({ id: `${i}`, from, protocol } as DecryptedMessage));

  it('starts with the new kind when they can get it, and asks first when they cannot', () => {
    expect(choosePath([], PEER, list)).toBe('nip17');
    expect(choosePath([], PEER, 'none')).toBe('ask');
    expect(choosePath([], PEER, 'uncertain')).toBe('ask');
  });

  it('answers an old message in the old way, until the user switches', () => {
    expect(choosePath(talk([PEER, 'nip04']), PEER, list)).toBe('nip04');
    expect(choosePath(talk([PEER, 'nip04']), PEER, 'none')).toBe('nip04');
    expect(choosePath(talk([PEER, 'nip04'], [ME, 'nip17']), PEER, list)).toBe('nip17');
    expect(choosePath(talk([PEER, 'nip04'], [ME, 'nip17'], [PEER, 'nip04']), PEER, list)).toBe('nip04');
  });

  it('uses the new kind once they reacted, because only that kind has reactions', () => {
    const reacted = (from: string) => [{ from: ME, protocol: 'nip04' as const, reactions: [{ emoji: '👍', from, id: 'r' }] }, { from: PEER, protocol: 'nip04' as const }];
    expect(choosePath(reacted(PEER), PEER, list)).toBe('nip17');
    expect(choosePath(reacted(ME), PEER, list)).toBe('nip04');
    expect(choosePath(reacted(PEER), PEER, 'none')).toBe('nip04');
  });

  it('never goes from the new kind to the old one without asking', () => {
    expect(choosePath(talk([PEER, 'nip17']), PEER, 'none')).toBe('ask');
    expect(choosePath(talk([PEER, 'nip04'], [PEER, 'nip17']), PEER, 'uncertain')).toBe('ask');
  });

  it('asks only once for someone who never answered', () => {
    expect(choosePath(talk([ME, 'nip04']), PEER, 'none')).toBe('nip04');
    expect(choosePath(talk([ME, 'nip04']), PEER, list)).toBe('nip17');
  });
});
