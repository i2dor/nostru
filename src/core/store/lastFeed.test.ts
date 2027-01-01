import { afterEach, describe, expect, it, vi } from 'vitest';
import type { NostrEvent } from 'nostr-tools';

const store: Record<string, unknown> = {};
vi.stubGlobal('chrome', { storage: { local: {
  get: async (key: string) => ({ [key]: store[key] }),
  set: async (data: Record<string, unknown>) => { Object.assign(store, JSON.parse(JSON.stringify(data))); },
  remove: async (key: string) => { delete store[key]; },
} } });

import { getLastFeed, saveLastFeed } from './lastFeed';

const KEY = '11'.repeat(32);
const post = (n: number, content = 'x') => ({ id: `${n}`, pubkey: `p${n % 2}`, kind: 1, created_at: n, tags: [], content, sig: '' }) as NostrEvent;

afterEach(() => { vi.useRealTimers(); });

describe('the feed as it was last seen', () => {
  it('keeps the first posts of an account with who wrote them, and leaves out the huge ones', async () => {
    await saveLastFeed('me', KEY, [post(0, 'y'.repeat(30_000)), ...Array.from({ length: 50 }, (_, i) => post(i + 1))], who => (who === 'p1' ? { name: 'One' } : undefined));
    const kept = await getLastFeed<{ name: string }>('me', KEY);
    expect(kept?.posts).toHaveLength(30);
    expect(kept?.posts[0].id).toBe('1');
    expect(kept?.people).toEqual({ p1: { name: 'One' } });
    expect(await getLastFeed('other', KEY)).toBeNull();
    expect(await getLastFeed('me', '22'.repeat(32))).toBeNull();
    expect(JSON.stringify(store)).not.toContain('One');
  });

  it('is too old after three days', async () => {
    vi.useFakeTimers();
    await saveLastFeed('me', KEY, [post(1)], () => undefined);
    vi.advanceTimersByTime(73 * 3600_000);
    expect(await getLastFeed('me', KEY)).toBeNull();
  });
});
