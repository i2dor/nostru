import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { finalizeEvent, generateSecretKey, getPublicKey, type NostrEvent } from 'nostr-tools';

const { deliver, listen } = vi.hoisted(() => ({ deliver: vi.fn(), listen: vi.fn() }));
vi.mock('../dm/socket', () => ({ deliver, listen }));

import { askFeedService } from './feedService';
import type { FeedService } from './explore';

const key = generateSecretKey();
const service: FeedService = { address: 'x', pubkey: getPublicKey(key), name: 'S', about: '', personal: false };
const ME = 'a'.repeat(64);
const POST = 'b'.repeat(64);

describe('askFeedService', () => {
  const ended = vi.fn();
  beforeEach(() => {
    vi.clearAllMocks();
    deliver.mockResolvedValue(1);
    listen.mockReturnValue(ended);
  });
  afterEach(() => { vi.useRealTimers(); });

  function ask(me: string | null = null, more: Promise<string[]> = Promise.resolve([])) {
    const onAnswer = vi.fn();
    const stop = askFeedService(service, ['wss://a.test', 'wss://b.test'], me, more, onAnswer);
    const [, request, signedWith] = deliver.mock.calls[0] as unknown as [string[], NostrEvent, Uint8Array];
    const hear = (listen.mock.calls[0] as unknown as [string, object, Uint8Array, { onEvent: (e: NostrEvent) => void }])[3].onEvent;
    const reply = (kind: number, content: string, tags: string[][] = [], by = key) =>
      hear(finalizeEvent({ kind, content, tags: [['e', request.id], ...tags], created_at: 1 }, by) as NostrEvent);
    return { onAnswer, stop, request, signedWith, reply, hear };
  }

  it('asks on every relay, without saying who asks', () => {
    const { request, signedWith } = ask();
    expect(request.kind).toBe(5300);
    expect(request.tags).toContainEqual(['p', service.pubkey]);
    expect(request.pubkey).toBe(getPublicKey(signedWith));
    expect(JSON.stringify(request)).not.toContain(ME);
    expect(listen).toHaveBeenCalledTimes(2);
    expect(listen.mock.calls[0][1]).toEqual({ kinds: [6300, 7000], '#e': [request.id] });
  });

  it('asks also where the service reads, once each', async () => {
    const { request } = ask(null, Promise.resolve(['wss://a.test', 'wss://own.test']));
    await Promise.resolve();
    await Promise.resolve();
    expect(deliver.mock.calls[1].slice(0, 2)).toEqual([['wss://own.test'], request]);
    expect(listen).toHaveBeenCalledTimes(3);
  });

  it('names the user only when it is told to', () => {
    expect(ask(ME).request.tags).toContainEqual(['param', 'user', ME]);
  });

  it('takes the first answer of this service and ends', () => {
    const { onAnswer, reply } = ask();
    reply(6300, JSON.stringify([['e', POST]]), [], generateSecretKey()); // somebody else
    reply(7000, '', [['status', 'processing']]);
    expect(onAnswer).not.toHaveBeenCalled();
    reply(6300, JSON.stringify([['e', POST]]));
    reply(6300, '[]');
    expect(onAnswer).toHaveBeenCalledTimes(1);
    expect(onAnswer).toHaveBeenCalledWith({ status: 'feed', items: { ids: [POST], addresses: [] } });
    expect(ended).toHaveBeenCalledTimes(2);
  });

  it('says why there is no feed', async () => {
    const paid = ask();
    paid.reply(7000, '', [['status', 'payment-required']]);
    expect(paid.onAnswer).toHaveBeenCalledWith({ status: 'payment' });
    vi.clearAllMocks();
    vi.useFakeTimers();
    const silent = ask();
    await vi.advanceTimersByTimeAsync(25_000);
    expect(silent.onAnswer).toHaveBeenCalledWith({ status: 'silent' });
  });

  it('says nothing after it was stopped', async () => {
    vi.useFakeTimers();
    const { onAnswer, stop } = ask();
    stop();
    await vi.advanceTimersByTimeAsync(30_000);
    expect(onAnswer).not.toHaveBeenCalled();
  });
});
