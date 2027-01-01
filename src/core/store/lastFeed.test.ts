import { afterEach, describe, expect, it, vi } from 'vitest';
import type { NostrEvent } from 'nostr-tools';

const store: Record<string, unknown> = {};
vi.stubGlobal('chrome', { storage: { session: {
  get: async (key: string) => ({ [key]: store[key] }),
  set: async (data: Record<string, unknown>) => { Object.assign(store, JSON.parse(JSON.stringify(data))); },
  remove: async (key: string) => { delete store[key]; },
} } });

import { forgetLastFeed, getLastFeed, saveLastFeed } from './lastFeed';

const post = (n: number, content = 'x') => ({ id: `${n}`, pubkey: `p${n % 2}`, kind: 1, created_at: n, tags: [], content, sig: '' }) as NostrEvent;

afterEach(() => { vi.useRealTimers(); });

describe('the feed as it was last seen', () => {
  it('keeps the first posts of an account with who wrote them, and leaves out the huge ones', async () => {
    await saveLastFeed('me', [post(0, 'y'.repeat(30_000)), ...Array.from({ length: 50 }, (_, i) => post(i + 1))], who => (who === 'p1' ? { name: 'One' } : undefined));
    const kept = await getLastFeed<{ name: string }>('me');
    expect(kept?.posts).toHaveLength(30);
    expect(kept?.posts[0].id).toBe('1');
    expect(kept?.people).toEqual({ p1: { name: 'One' } });
    expect(await getLastFeed('other')).toBeNull();
    await forgetLastFeed('me');
    expect(await getLastFeed('me')).toBeNull();
  });

  it('is too old after a day', async () => {
    vi.useFakeTimers();
    await saveLastFeed('me', [post(1)], () => undefined);
    vi.advanceTimersByTime(25 * 3600_000);
    expect(await getLastFeed('me')).toBeNull();
  });
});
