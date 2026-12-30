import { beforeEach, describe, expect, it, vi } from 'vitest';
import { getLastEmojis, LAST_EMOJIS_KEY, rememberEmoji } from './emojis';

let store: Record<string, unknown> = {};
vi.stubGlobal('chrome', { storage: { local: { get: async (k: string) => ({ [k]: store[k] }), set: async (v: object) => { Object.assign(store, v); } } } });
beforeEach(() => { store = {}; });

describe('the emojis used last', () => {
  it('come newest first, once each, and not more than sixteen', async () => {
    for (const emoji of ['🔥', '⚡', '🔥']) await rememberEmoji(emoji);
    expect(await getLastEmojis()).toEqual(['🔥', '⚡']);
    for (let i = 0; i < 30; i++) await rememberEmoji(`e${i}`);
    expect(await getLastEmojis()).toHaveLength(16);
  });

  it('survive a broken entry', async () => {
    store[LAST_EMOJIS_KEY] = 'x';
    expect(await getLastEmojis()).toEqual([]);
  });
});
