import { describe, expect, it } from 'vitest';
import { findRooms, inOrder, snippetOf } from './find';
import type { Conversation, TalkMessage } from './types';

const say = (content: string, more: Partial<TalkMessage> = {}) => ({ id: content, from: 'x', content, timestamp: 1, people: [], protocol: 'nip17', reactions: [], ...more }) as TalkMessage;
const room = (id: string, ...messages: TalkMessage[]): Conversation => ({ id, ids: [id], people: [id], subject: '', messages, lastMessage: messages.at(-1) ?? null });
const ana = room('Ana', say('Ne vedem sâmbătă la gară'), say('ok'));
const bob = room('Bob', say('ana are mere'), say('gara de nord'), say('', { file: { name: 'Gara.pdf', type: 'application/pdf', urls: [], key: '', nonce: '' } }));
const rooms = [ana, bob];
const nameOf = (r: Conversation) => r.id;

describe('looking through the conversations', () => {
  it('finds names first, then the newest message with all the words, whatever the accents', () => {
    expect(findRooms(rooms, ' ana', nameOf)).toEqual([{ room: ana }, { room: bob, message: bob.messages[0] }]);
    expect(findRooms(rooms, 'GARA sambata', nameOf)).toEqual([{ room: ana, message: ana.messages[0] }]);
    expect(findRooms(rooms, 'gara', nameOf)[1].message?.file?.name).toBe('Gara.pdf');
    expect(findRooms(rooms, '  ', nameOf)).toEqual([]);
    expect(findRooms(rooms, 'nobody', nameOf)).toEqual([]);
  });

  it('shows the place where the words are', () => {
    expect(snippetOf(say('scurt și la gară'), 'gara')).toBe('scurt și la gară');
    expect(snippetOf(say(`${'bla '.repeat(30)}ne vedem la GARĂ mâine`), 'gara')).toMatch(/^\.\.\..{20,28}GARĂ mâine$/);
  });
});

describe('the order', () => {
  const key = room('npub1abc'), zoe = room('zoe');
  it('follows what was chosen', () => {
    const all = [key, zoe, bob, ana];
    const order = (sort: Parameters<typeof inOrder>[1]) => inOrder(all, sort, r => (r === ana ? 2 : 0), nameOf).map(r => r.id);
    expect(order('new')).toEqual(['npub1abc', 'zoe', 'Bob', 'Ana']);
    expect(order('old')).toEqual(['Ana', 'Bob', 'zoe', 'npub1abc']);
    expect(order('unread')).toEqual(['Ana', 'npub1abc', 'zoe', 'Bob']);
    expect(order('name')).toEqual(['Ana', 'Bob', 'zoe', 'npub1abc']);
  });
});
