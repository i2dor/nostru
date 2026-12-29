import { describe, it, expect, vi, beforeEach } from 'vitest';
import type { FetchResult } from './fetch';
import { NDKEvent } from '@nostr-dev-kit/ndk';
import type NDK from '@nostr-dev-kit/ndk';

vi.mock('@nostr-dev-kit/ndk');
vi.mock('./fetch', () => ({ fetchLatestEvent: vi.fn(), recordPublished: vi.fn() }));

import { fetchLatestEvent } from './fetch';
import { follow, followAll } from './follows';

const SELF = 'self'.padEnd(64, '0');
const TARGET_A = 'aaaa'.padEnd(64, '0');
const TARGET_B = 'bbbb'.padEnd(64, '0');

function makeNdk(fetchResult: FetchResult): NDK {
  const mockSigner = { user: vi.fn().mockResolvedValue({ pubkey: SELF }) };
  vi.mocked(fetchLatestEvent).mockResolvedValue(fetchResult);
  vi.mocked(NDKEvent).mockImplementation((_ndk, props) => ({
    ...(props ?? {}),
    sign: vi.fn().mockResolvedValue(undefined),
    publish: vi.fn().mockResolvedValue(undefined),
  }) as unknown as NDKEvent);
  return { signer: mockSigner } as unknown as NDK;
}

function foundWith(tags: string[][]): FetchResult {
  return {
    status: 'found',
    event: { tags, content: '', created_at: 1000 } as unknown as NDKEvent,
  };
}

describe('follow - petname and relay hint preserved (correction 1)', () => {
  beforeEach(() => { vi.clearAllMocks(); });

  it('[petname+relay preserved] follow adds new pubkey without touching existing petname/relay', async () => {
    // Existing: p-tag with petname at pos 2 and relay hint at pos 3
    const existing = [
      ['p', TARGET_A, 'wss://hint.relay', 'Alice'],  // petname + relay preserved
      ['e', 'some-event'],
    ];
    const ndk = makeNdk(foundWith(existing));

    await follow(ndk, TARGET_B);

    const ev = vi.mocked(NDKEvent).mock.results[0].value as { tags: string[][] };
    // Original p-tag with petname MUST still be there verbatim
    expect(ev.tags).toContainEqual(['p', TARGET_A, 'wss://hint.relay', 'Alice']);
    // e-tag preserved
    expect(ev.tags).toContainEqual(['e', 'some-event']);
    // New follow added
    expect(ev.tags.some(t => t[0] === 'p' && t[1] === TARGET_B)).toBe(true);
  });

  it('[petname+relay preserved] no-op when already following', async () => {
    const existing = [['p', TARGET_A, '', 'Alice']];
    const ndk = makeNdk(foundWith(existing));

    await follow(ndk, TARGET_A);

    // No new event published since already following
    expect(vi.mocked(NDKEvent).mock.results).toHaveLength(0);
  });
});

describe('follow - two simultaneous follows serialized (correction 2)', () => {
  beforeEach(() => { vi.clearAllMocks(); });

  it('[two simultaneous follows] second follow sees result of first', async () => {
    // First fetch returns empty list; second fetch (inside serial queue) should see updated list
    let callCount = 0;
    vi.mocked(fetchLatestEvent).mockImplementation(async () => {
      callCount++;
      if (callCount === 1) return { status: 'not_found', responded: 0, total: 1 };
      // Second call sees what first published (simulate updated relay state)
      return foundWith([['p', TARGET_A]]);
    });
    vi.mocked(NDKEvent).mockImplementation((_ndk, props) => ({
      ...(props ?? {}),
      sign: vi.fn().mockResolvedValue(undefined),
      publish: vi.fn().mockResolvedValue(undefined),
    }) as unknown as NDKEvent);

    const mockSigner = { user: vi.fn().mockResolvedValue({ pubkey: SELF }) };
    const ndk = { signer: mockSigner } as unknown as NDK;

    // Fire both simultaneously
    await Promise.all([
      follow(ndk, TARGET_A, { force: true }),
      follow(ndk, TARGET_B, { force: true }),
    ]);

    // Two publishes should have happened (one per follow, serialized)
    expect(vi.mocked(NDKEvent).mock.results).toHaveLength(2);

    // First published: just TARGET_A (from empty list)
    const first = vi.mocked(NDKEvent).mock.results[0].value as { tags: string[][] };
    expect(first.tags.some(t => t[0] === 'p' && t[1] === TARGET_A)).toBe(true);

    // Second published: sees updated list from relay, adds TARGET_B
    const second = vi.mocked(NDKEvent).mock.results[1].value as { tags: string[][] };
    expect(second.tags.some(t => t[0] === 'p' && t[1] === TARGET_B)).toBe(true);
  });
});

describe('followAll', () => {
  beforeEach(() => { vi.clearAllMocks(); });

  it('publishes one list with everyone new, and keeps the rest', async () => {
    const ndk = makeNdk(foundWith([['p', TARGET_A, '', 'Alice']]));
    await followAll(ndk, [TARGET_A, TARGET_B, TARGET_B]);
    expect(vi.mocked(NDKEvent)).toHaveBeenCalledTimes(1);
    const ev = vi.mocked(NDKEvent).mock.results[0].value as { tags: string[][] };
    expect(ev.tags).toEqual([['p', TARGET_A, '', 'Alice'], ['p', TARGET_B]]);
  });

  it('starts a list only when told to', async () => {
    const ndk = makeNdk({ status: 'not_found', responded: 3, total: 3 });
    await expect(followAll(ndk, [TARGET_A])).rejects.toThrow();
    expect(vi.mocked(NDKEvent)).not.toHaveBeenCalled();
    await followAll(ndk, [TARGET_A], { force: true });
    expect(vi.mocked(NDKEvent)).toHaveBeenCalledTimes(1);
  });

  it('stops when too few relays answered, even when told to start a list', async () => {
    const ndk = makeNdk({ status: 'uncertain', responded: 2, total: 6 });
    await expect(followAll(ndk, [TARGET_A], { force: true })).rejects.toThrow('2/6');
    expect(vi.mocked(NDKEvent)).not.toHaveBeenCalled();
  });

  it('lets an account made a moment ago follow people when only some relays answered', async () => {
    const ndk = makeNdk({ status: 'uncertain', responded: 2, total: 6 });
    await followAll(ndk, [TARGET_A], { force: true, isNew: true });
    const ev = vi.mocked(NDKEvent).mock.results[0].value as { tags: string[][] };
    expect(ev.tags).toEqual([['p', TARGET_A]]);
  });

  it('keeps a list that a new account already has', async () => {
    const ndk = makeNdk(foundWith([['p', TARGET_A]]));
    await followAll(ndk, [TARGET_B], { force: true, isNew: true });
    const ev = vi.mocked(NDKEvent).mock.results[0].value as { tags: string[][] };
    expect(ev.tags).toEqual([['p', TARGET_A], ['p', TARGET_B]]);
  });

  it('stops for a new account too when no relay answered', async () => {
    const ndk = makeNdk({ status: 'uncertain', responded: 0, total: 6 });
    await expect(followAll(ndk, [TARGET_A], { force: true, isNew: true })).rejects.toThrow('0/6');
    expect(vi.mocked(NDKEvent)).not.toHaveBeenCalled();
  });
});
