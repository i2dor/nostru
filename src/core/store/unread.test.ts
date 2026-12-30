import { beforeEach, describe, expect, it, vi } from 'vitest';
import { addUnread, clearUnread, countText, getUnread } from './unread';

let store: Record<string, unknown> = {};
const set = vi.fn(async (values: Record<string, unknown>) => { Object.assign(store, values); });
vi.stubGlobal('chrome', { storage: { local: { get: async (k: string) => ({ [k]: store[k] }), set } } });

const posts = (...ids: string[]) => ids.map(id => ({ id, kind: 7 }));
const notes = (...ids: string[]) => ids.map(id => ({ id, sign: 'reaction' }));

beforeEach(() => { store = {}; set.mockClear(); });

describe('what the user has not seen yet', () => {
  it('counts each notification once and adds up the messages, for each account', async () => {
    await addUnread('me', posts('a', 'b', 'a'), 1);
    await addUnread('me', posts('b', 'c'), 2);
    expect(await getUnread('me')).toEqual({ notes: notes('a', 'b', 'c'), messages: 3 });
    expect(await getUnread('other')).toEqual({ notes: [], messages: 0 });
  });

  it('writes nothing when nothing is new', async () => {
    await addUnread('me', [], 0);
    expect(set).not.toHaveBeenCalled();
  });

  it('forgets only what the user looked at', async () => {
    await addUnread('me', posts('a'), 2);
    await clearUnread('me', 'notes');
    expect(await getUnread('me')).toEqual({ notes: [], messages: 2 });
    await clearUnread('me', 'messages');
    expect(await getUnread('me')).toEqual({ notes: [], messages: 0 });
  });

  it('is written short', () => {
    expect([0, 7, 99, 100].map(countText)).toEqual(['', '7', '99', '99+']);
  });
});
