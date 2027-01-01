import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { NostrEvent } from 'nostr-tools';

const local: Record<string, unknown> = {};
const session: Record<string, unknown> = {};
const area = (store: Record<string, unknown>) => ({
  get: async (key: string) => (key in store ? { [key]: store[key] } : {}),
  set: async (data: object) => { Object.assign(store, data); },
});
vi.stubGlobal('chrome', { storage: { local: area(local), session: area(session) } });

import { pageCommentTags } from '../pages/comments';
import { pageCacheKey } from '../pages/cache';
import { newOnPages } from './pages';

const say = (id: string, pubkey: string, created_at: number) => ({ id, pubkey, kind: 1111, created_at, content: 'x', sig: '', tags: pageCommentTags('https://a.test/') }) as NostrEvent;
const put = (...events: NostrEvent[]) => { session[pageCacheKey('me')] = { at: 1, events }; };

beforeEach(() => { for (const store of [local, session]) for (const key of Object.keys(store)) delete store[key]; });

describe('news from the pages where the user wrote', () => {
  it('starts with the first look, and tells each comment once', async () => {
    put(say('mine', 'me', 10), say('old', 'ana', 20));
    expect(await newOnPages('me', 100)).toEqual([]);
    put(say('mine', 'me', 10), say('old', 'ana', 20), say('b', 'ana', 120), say('a', 'bob', 110));
    expect((await newOnPages('me', 130)).map(event => event.id)).toEqual(['a', 'b']);
    expect(await newOnPages('me', 140)).toEqual([]);
  });

  it('leaves out who is blocked or muted, and what was on the screen', async () => {
    put(say('mine', 'me', 10));
    await newOnPages('me', 100);
    Object.assign(local, { 'blocks:me': ['bad'], 'mutes:me': ['loud'], 'notif_shown:me': ['seen'] });
    put(say('mine', 'me', 10), say('1', 'bad', 110), say('2', 'loud', 111), say('seen', 'ana', 112), say('4', 'ana', 113));
    expect((await newOnPages('me', 130)).map(event => event.id)).toEqual(['4']);
  });
});
