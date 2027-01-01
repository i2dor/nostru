import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Conversation, TalkMessage } from '../dm/types';

const store: Record<string, unknown> = {};
const area = {
  get: async (key: string) => (key in store ? { [key]: store[key] } : {}),
  set: async (data: object) => { Object.assign(store, data); },
  remove: async (key: string) => { delete store[key]; },
};
vi.stubGlobal('chrome', { storage: { local: area, session: { get: async () => ({}) } } });
vi.stubGlobal('navigator', { locks: { request: async (_: string, work: () => unknown) => work() } });

import { asksIn, getGroupLinks, giveLink, isAsking, linkOf, sayNo, stopLinks } from './groupLinks';

const KEY = '11'.repeat(32);
const now = Math.floor(Date.now() / 1000);
const room = (ids: string[], people: string[], messages: TalkMessage[] = []): Conversation => ({ id: ids[0], ids, people, subject: '', messages, lastMessage: null });
const ask = (id: string, from: string, join: string, timestamp = now): TalkMessage => ({ id, from, people: [from], content: 'x', timestamp, protocol: 'nip17', reactions: [], join });

beforeEach(() => { for (const key of Object.keys(store)) delete store[key]; });

describe('links to a group', () => {
  it('stay the same while they are good, and are kept encrypted', async () => {
    const link = await giveLink('me', KEY, ['ana,bob']);
    expect((await giveLink('me', KEY, ['ana,bob', 'g:1'])).token).toBe(link.token);
    expect((await giveLink('me', KEY, ['cid,dan'])).token).not.toBe(link.token);
    expect(JSON.stringify(store)).not.toContain(link.token);
    const given = await getGroupLinks('me', KEY);
    expect(linkOf(given, ['ana,bob'])?.token).toBe(link.token);
    expect(linkOf(given, ['ana,bob'], now + 8 * 24 * 3600)).toBeUndefined();
    await stopLinks('me', KEY, ['ana,bob']);
    expect(linkOf(await getGroupLinks('me', KEY), ['ana,bob'])).toBeUndefined();
  });

  it('show who asks, until they are in or got a no', async () => {
    const { token } = await giveLink('me', KEY, ['ana,bob']);
    const group = room(['ana,bob', 'g:1'], ['ana', 'bob']);
    const from = (who: string, message: TalkMessage) => room([who], [who], [message]);
    const rooms = [group, from('dan', ask('1', 'dan', token)), from('eve', ask('2', 'eve', 'f'.repeat(32))), from('ana', ask('3', 'ana', token)), from('late', ask('4', 'late', token, now + 9 * 24 * 3600))];
    const given = await getGroupLinks('me', KEY);
    expect(asksIn(rooms, given, 'me').map(a => [a.message.from, a.room.id])).toEqual([['dan', 'ana,bob']]);
    expect(isAsking(given, ask('1', 'dan', token), 'me')).toBe(true);
    expect(isAsking(given, ask('2', 'eve', 'f'.repeat(32)), 'me')).toBe(false);
    await sayNo('me', KEY, '1');
    expect(asksIn(rooms, await getGroupLinks('me', KEY), 'me')).toEqual([]);
  });
});
