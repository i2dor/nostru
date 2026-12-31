import { describe, it, expect, vi, beforeEach } from 'vitest';
import { NDKEvent, NDKRelaySet } from '@nostr-dev-kit/ndk';
import type NDK from '@nostr-dev-kit/ndk';
import type { FetchResult } from './fetch';

vi.mock('@nostr-dev-kit/ndk');
vi.mock('./fetch', () => ({ fetchLatestEvent: vi.fn(), recordPublished: vi.fn() }));

import { publishDeletion, publishProfile, publishReply, relaysHolding, sendTo } from './publish';
import { fetchLatestEvent } from './fetch';

type FakeEvent = {
  kind: number;
  content: string;
  tags: string[][];
  sign: ReturnType<typeof vi.fn>;
  publish: ReturnType<typeof vi.fn>;
};

function makeNdk(): NDK { return {} as NDK; }

describe('sendTo', () => {
  const event = (publish: () => Promise<unknown>) => {
    let took = () => {};
    return { event: { once: (_name: string, tell: () => void) => { took = tell; }, publish } as unknown as NDKEvent, take: () => took() };
  };

  it('is done when one relay took it, while another one hangs', async () => {
    const { event: post, take } = event(() => new Promise(() => {}));
    const sending = sendTo(makeNdk(), post, ['wss://a.test', 'wss://down.test']);
    take();
    await expect(sending).resolves.toBeUndefined();
  });

  it('says when no relay took it', async () => {
    await expect(sendTo(makeNdk(), event(() => Promise.reject(new Error('x'))).event, ['wss://down.test'])).rejects.toThrow('No relay took it');
  });
});

describe('publishDeletion', () => {
  let signMock: ReturnType<typeof vi.fn>;
  let publishMock: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    signMock = vi.fn().mockResolvedValue(undefined);
    publishMock = vi.fn().mockResolvedValue(undefined);
    vi.mocked(NDKEvent).mockClear();
    vi.mocked(NDKEvent).mockImplementation(() => ({
      kind: 0,
      content: '',
      tags: [] as string[][],
      sign: signMock,
      publish: publishMock,
    }) as unknown as NDKEvent);
  });

  it('publishes kind 5', async () => {
    await publishDeletion(makeNdk(), 'abc123', 1);
    const ev = vi.mocked(NDKEvent).mock.results[0].value as FakeEvent;
    expect(ev.kind).toBe(5);
  });

  it('sets e tag to the target event id', async () => {
    await publishDeletion(makeNdk(), 'abc123', 1);
    const ev = vi.mocked(NDKEvent).mock.results[0].value as FakeEvent;
    expect(ev.tags).toContainEqual(['e', 'abc123']);
  });

  it('sets k tag to the stringified event kind', async () => {
    await publishDeletion(makeNdk(), 'abc123', 1);
    const ev = vi.mocked(NDKEvent).mock.results[0].value as FakeEvent;
    expect(ev.tags).toContainEqual(['k', '1']);
  });

  it('stringifies non-kind-1 event kinds', async () => {
    await publishDeletion(makeNdk(), 'xyz789', 30023);
    const ev = vi.mocked(NDKEvent).mock.results[0].value as FakeEvent;
    expect(ev.tags).toContainEqual(['k', '30023']);
  });

  it('names the lasting address of a post that can be edited', async () => {
    await publishDeletion(makeNdk(), 'v2', 34235, [], '34235:anna:trip');
    const ev = vi.mocked(NDKEvent).mock.results[0].value as FakeEvent;
    expect(ev.tags).toEqual([['e', 'v2'], ['a', '34235:anna:trip'], ['k', '34235']]);
  });

  it('answers a note with a note, and a picture with a comment', async () => {
    const parent = (kind: number) => ({ id: 'x', pubkey: 'anna', kind, tags: [] }) as unknown as NDKEvent;
    await publishReply(makeNdk(), parent(1), ' hi ');
    await publishReply(makeNdk(), parent(20), 'nice');
    const [note, comment] = vi.mocked(NDKEvent).mock.calls.map(c => c[1] as unknown as { kind: number; content: string; tags: string[][] });
    expect(note).toEqual({ kind: 1, content: 'hi', tags: [['p', 'anna'], ['e', 'x', '', 'reply']] });
    expect(comment.kind).toBe(1111);
    expect(comment.tags).toContainEqual(['K', '20']);
  });

  it('calls sign before publish', async () => {
    const order: string[] = [];
    signMock.mockImplementation(() => { order.push('sign'); return Promise.resolve(); });
    publishMock.mockImplementation(() => { order.push('publish'); return Promise.resolve(); });
    await publishDeletion(makeNdk(), 'abc123', 1);
    expect(order).toEqual(['sign', 'publish']);
  });

  it('sends the request to the relays in use and to those that had the post', async () => {
    const ndk = { pool: { relays: new Map([['a', { url: 'wss://a' }], ['b', { url: 'wss://b' }]]) } } as unknown as NDK;
    const urls = relaysHolding(ndk, { onRelays: [{ url: 'wss://b' }, { url: 'wss://c' }] } as unknown as NDKEvent);
    expect(urls).toEqual(['wss://a', 'wss://b', 'wss://c']);
    const relaySet = {} as NDKRelaySet;
    vi.mocked(NDKRelaySet.fromRelayUrls).mockReturnValue(relaySet);
    await publishDeletion(ndk, 'abc123', 1, urls);
    expect(NDKRelaySet.fromRelayUrls).toHaveBeenCalledWith(urls, ndk);
    expect(publishMock).toHaveBeenCalledWith(relaySet);
  });
});

const SELF = 'self'.padEnd(64, '0');

function makeProfileNdk(): NDK {
  return { signer: { user: vi.fn().mockResolvedValue({ pubkey: SELF }) } } as unknown as NDK;
}

function mockFetch(result: FetchResult): void {
  vi.mocked(fetchLatestEvent).mockResolvedValue(result);
}

function foundProfile(fields: Record<string, unknown>, tags: string[][] = []): FetchResult {
  return {
    status: 'found',
    event: { content: JSON.stringify(fields), tags, created_at: 1000 } as unknown as import('@nostr-dev-kit/ndk').NDKEvent,
  };
}

describe('[2d-13] publishProfile: change 1 of 5 fields; cleared field disappears', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(NDKEvent).mockImplementation((_ndk, props) => ({
      ...(props ?? {}),
      sign: vi.fn().mockResolvedValue(undefined),
      publish: vi.fn().mockResolvedValue(undefined),
    }) as unknown as NDKEvent);
  });

  it('[2d-13] changed field updated, cleared field removed, unchanged fields preserved', async () => {
    mockFetch(foundProfile({ name: 'Alice', about: 'bio', website: 'https://a.com', lud16: 'ln@a.com', nip05: 'alice@a.com' }));
    const ndk = makeProfileNdk();
    await publishProfile(ndk, { name: 'Bob', about: '' }); // change name, clear about
    const ev = vi.mocked(NDKEvent).mock.results[0].value as { content: string };
    const content = JSON.parse(ev.content) as Record<string, string>;
    expect(content.name).toBe('Bob');       // updated
    expect(content.about).toBeUndefined();  // cleared
    expect(content.website).toBe('https://a.com'); // unchanged
    expect(content.lud16).toBe('ln@a.com'); // unchanged
    expect(content.nip05).toBe('alice@a.com'); // unchanged
  });
});

describe('[2d-14] publishProfile: uncertain + JSON invalid = zero publishes', () => {
  beforeEach(() => { vi.clearAllMocks(); });

  it('[2d-14] uncertain: throws UncertainRelaysError, no publish', async () => {
    mockFetch({ status: 'uncertain', responded: 2, total: 7 });
    const ndk = makeProfileNdk();
    await expect(publishProfile(ndk, { name: 'x' })).rejects.toThrow();
    expect(vi.mocked(NDKEvent)).not.toHaveBeenCalled();
  });

  it('JSON invalid content: throws, no publish', async () => {
    vi.mocked(fetchLatestEvent).mockResolvedValue({
      status: 'found',
      event: { content: 'not-json', tags: [], created_at: 1000 } as unknown as import('@nostr-dev-kit/ndk').NDKEvent,
    });
    const ndk = makeProfileNdk();
    await expect(publishProfile(ndk, { name: 'x' })).rejects.toThrow();
    expect(vi.mocked(NDKEvent)).not.toHaveBeenCalled();
  });

  it('JSON is an array (not object): throws, no publish', async () => {
    vi.mocked(fetchLatestEvent).mockResolvedValue({
      status: 'found',
      event: { content: '["a","b"]', tags: [], created_at: 1000 } as unknown as import('@nostr-dev-kit/ndk').NDKEvent,
    });
    const ndk = makeProfileNdk();
    await expect(publishProfile(ndk, { name: 'x' })).rejects.toThrow();
    expect(vi.mocked(NDKEvent)).not.toHaveBeenCalled();
  });
});

describe('[2d-15] publishProfile, not_found: without force vs with force', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(NDKEvent).mockImplementation((_ndk, props) => ({
      ...(props ?? {}),
      sign: vi.fn().mockResolvedValue(undefined),
      publish: vi.fn().mockResolvedValue(undefined),
    }) as unknown as NDKEvent);
  });

  it('[2d-15] not_found without force: throws ListNotFoundError, no publish', async () => {
    mockFetch({ status: 'not_found', responded: 2, total: 3 });
    const ndk = makeProfileNdk();
    await expect(publishProfile(ndk, { name: 'x' })).rejects.toThrow();
    expect(vi.mocked(NDKEvent)).not.toHaveBeenCalled();
  });

  it('not_found with force: publishes with empty existing content', async () => {
    mockFetch({ status: 'not_found', responded: 2, total: 3 });
    const ndk = makeProfileNdk();
    await publishProfile(ndk, { name: 'NewUser' }, { force: true });
    expect(vi.mocked(NDKEvent)).toHaveBeenCalled();
    const ev = vi.mocked(NDKEvent).mock.results[0].value as { content: string; kind: number };
    expect(ev.kind).toBe(0);
    const content = JSON.parse(ev.content) as Record<string, string>;
    expect(content.name).toBe('NewUser');
  });
});
