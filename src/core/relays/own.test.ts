import { describe, it, expect, vi, beforeEach } from 'vitest';
import type NDK from '@nostr-dev-kit/ndk';
import type { NostrEvent } from 'nostr-tools';

const { fetchLatestEvent, askRelay } = vi.hoisted(() => ({ fetchLatestEvent: vi.fn(), askRelay: vi.fn() }));
vi.mock('../events/fetch', () => ({ fetchLatestEvent, onPublished: vi.fn() }));
vi.mock('../events/askRelay', () => ({ askRelay }));

import { MAX_LISTED, findRelayList, readRelayList, sameRelays, switchRelays } from './own';

const ME = 'a'.repeat(64);
const both = (url: string) => ({ url, read: true, write: true });

describe('readRelayList', () => {
  it('reads what each relay is for, and joins an address that is there twice', () => {
    expect(readRelayList([
      ['r', 'wss://both.test/'], ['r', 'wss://in.test', 'read'], ['r', 'wss://out.test', 'write'],
      ['r', 'wss://twice.test', 'read'], ['r', 'wss://twice.test/', 'write'], ['p', 'wss://other.test'],
    ])).toEqual([
      both('wss://both.test'), { url: 'wss://in.test', read: true, write: false },
      { url: 'wss://out.test', read: false, write: true }, both('wss://twice.test'),
    ]);
  });

  it('leaves out addresses that are not safe, and stops at ten', () => {
    expect(readRelayList([['r', 'ws://a.test'], ['r', 'wss://localhost'], ['r', 'wss://192.168.1.1'], ['r', 'x'], ['r']])).toEqual([]);
    expect(readRelayList(Array.from({ length: 40 }, (_, i) => ['r', `wss://r${i}.test`]))).toHaveLength(MAX_LISTED);
  });
});

describe('findRelayList', () => {
  const ndk = {} as NDK;
  const directory = (event: Partial<NostrEvent> | null, answers = true) => askRelay.mockImplementation(
    (_url: string, _question: unknown, onEvent: (e: unknown) => void, onAnswered: () => void) => {
      setTimeout(() => { if (event) onEvent(event); if (answers) onAnswered(); }, 0);
      return () => {};
    });
  beforeEach(() => { vi.clearAllMocks(); });

  it('gives the list that the relays have', async () => {
    fetchLatestEvent.mockResolvedValue({ status: 'found', event: { tags: [['r', 'wss://a.test']] } });
    expect(await findRelayList(ndk, ME)).toEqual([both('wss://a.test')]);
    expect(askRelay).not.toHaveBeenCalled();
  });

  it('asks the directory of lists when the relays have none', async () => {
    fetchLatestEvent.mockResolvedValue({ status: 'not_found', responded: 3, total: 4 });
    directory({ tags: [['r', 'wss://b.test']], created_at: 1 });
    expect(await findRelayList(ndk, ME)).toEqual([both('wss://b.test')]);
    expect(askRelay.mock.calls[0].slice(0, 2)).toEqual(['wss://purplepag.es', { kinds: [10002], authors: [ME] }]);
  });

  it('tells no list from no answer', async () => {
    directory(null);
    fetchLatestEvent.mockResolvedValue({ status: 'not_found', responded: 3, total: 4 });
    expect(await findRelayList(ndk, ME)).toBe('none');
    fetchLatestEvent.mockResolvedValue({ status: 'uncertain', responded: 1, total: 4 });
    expect(await findRelayList(ndk, ME)).toBe('uncertain');
    fetchLatestEvent.mockResolvedValue({ status: 'found', event: { tags: [] } });
    expect(await findRelayList(ndk, ME)).toBe('none');
  });
});

describe('sameRelays', () => {
  it('does not mind the order or a slash at the end', () => {
    expect(sameRelays([both('wss://a.test/'), both('wss://b.test')], [both('wss://b.test'), both('wss://A.test')])).toBe(true);
    expect(sameRelays([both('wss://a.test')], [{ ...both('wss://a.test'), write: false }])).toBe(false);
    expect(sameRelays([both('wss://a.test')], [])).toBe(false);
  });
});

describe('switchRelays', () => {
  it('leaves the relays that are not on the list and keeps the others connected', () => {
    const relays = new Map([['wss://a.test/', {}], ['wss://b.test/', {}]]);
    const removeRelay = vi.fn((url: string) => relays.delete(url));
    const addExplicitRelay = vi.fn();
    const ndk = { pool: { relays, removeRelay }, addExplicitRelay, explicitRelayUrls: ['wss://a.test/', 'wss://b.test/'] } as unknown as NDK;
    switchRelays(ndk, ['wss://b.test', 'wss://c.test']);
    expect(removeRelay.mock.calls).toEqual([['wss://a.test/']]);
    expect(addExplicitRelay.mock.calls.map(c => c[0])).toEqual(['wss://b.test', 'wss://c.test']);
    expect(ndk.explicitRelayUrls).toEqual(['wss://b.test/']); // NDK connects again to all that stand here
  });
});
