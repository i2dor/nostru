import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Conversation, TalkMessage } from '../dm/types';
import { archiveRoom, beginCounting, dmRoomsKey, forgetMessages, getDmRooms, isArchived, lastIn, lastsIn, readRoom, setLasts, sortRooms, unreadIn, withoutGone } from './dmRooms';

const store: Record<string, unknown> = {};
const KEY = '1'.repeat(64);
beforeEach(() => {
  for (const k of Object.keys(store)) delete store[k];
  vi.stubGlobal('navigator', { locks: { request: (_: string, what: () => Promise<unknown>) => what() } });
  const area = {
    get: async (k: string) => (k in store ? { [k]: store[k] } : {}),
    set: async (o: object) => { Object.assign(store, structuredClone(o)); },
    remove: async (k: string) => { delete store[k]; },
  };
  vi.stubGlobal('chrome', { storage: { local: area, session: area } });
});

const bob = 'b'.repeat(64);
const say = (id: string, timestamp: number, from = bob) => ({ id: id.repeat(64).slice(0, 64), from, timestamp, content: id, people: [bob], protocol: 'nip17', reactions: [] }) as TalkMessage;
const room = (...messages: TalkMessage[]): Conversation => ({ id: bob, ids: [bob, 'g:sign'], people: [bob], subject: '', messages, lastMessage: messages.at(-1) ?? null });
const now = () => getDmRooms('me', KEY, 100);

describe('what the user did with their conversations', () => {
  it('counts only what came after the first look, and not one’s own', async () => {
    expect(unreadIn(await now(), room(say('a', 90), say('b', 110), say('c', 120, 'me')), 'me')).toBe(1);
    await beginCounting('me', KEY);
    const { since } = await getDmRooms('me', KEY, 5);
    expect(since).toBeGreaterThan(1_700_000_000); // it does not move
  });

  it('remembers what was read, and never goes back', async () => {
    const at = Math.floor(Date.now() / 1000) + 500;
    await readRoom('me', KEY, [bob], at);
    const before = store[dmRoomsKey('me')];
    await readRoom('me', KEY, [bob], 5);
    expect(store[dmRoomsKey('me')]).toBe(before);
    expect(unreadIn(await now(), room(say('a', at), say('b', at + 1)), 'me')).toBe(1);
  });

  it('keeps how long messages stay in each conversation, under any of its names', async () => {
    expect(lastsIn(await now(), [bob])).toBe(0);
    await setLasts('me', KEY, [bob, 'g:sign'], 3600);
    expect(lastsIn(await now(), ['g:sign'])).toBe(3600);
    await setLasts('me', KEY, [bob, 'g:sign'], 0);
    expect(lastsIn(await now(), [bob])).toBe(0);
  });

  it('puts a conversation away until something new comes, under any of its names', async () => {
    const quiet = room(say('a', 50));
    await archiveRoom('me', KEY, quiet, true);
    expect(isArchived(await now(), quiet)).toBe(true);
    expect(isArchived(await now(), { ...quiet, ids: ['other', 'g:sign'] })).toBe(true);
    expect(isArchived(await now(), room(say('a', 50), say('b', 51)))).toBe(false);
    await archiveRoom('me', KEY, quiet, false);
    expect(isArchived(await now(), quiet)).toBe(false);
  });

  it('takes no date that is still to come for the newest', async () => {
    const soon = Math.floor(Date.now() / 1000), far = 9e12;
    const sly = room(say('a', soon - 100), say('sly', far));
    await readRoom('me', KEY, sly.ids, lastIn(sly));
    await archiveRoom('me', KEY, sly, true);
    expect(unreadIn(await now(), sly, 'me')).toBe(0);
    expect(isArchived(await now(), sly)).toBe(true);
    const later = room(say('a', soon - 100), say('sly', far), say('b', soon + 60));
    expect(unreadIn(await now(), later, 'me')).toBe(1);
    expect(isArchived(await now(), later)).toBe(false);
  });

  it('keeps what was deleted away, and shows what comes later', async () => {
    await forgetMessages('me', KEY, [say('a', 1).id]);
    await sortRooms('me', KEY, 'name');
    const { gone, sort } = await now();
    expect(sort).toBe('name');
    expect(withoutGone([room(say('a', 1))], new Set(gone))).toEqual([]);
    const [left] = withoutGone([room(say('a', 1), say('b', 2))], new Set(gone));
    expect(left.messages.map(m => m.content)).toEqual(['b']);
    expect(left.lastMessage?.content).toBe('b');
  });

  it('writes nothing that can be read', async () => {
    await archiveRoom('me', KEY, room(say('a', 50)), true);
    expect(JSON.stringify(store)).not.toContain(bob.slice(0, 16));
  });
});
