import { describe, expect, it } from 'vitest';
import { newSince, roomId, roomsOf, roomWith, withoutBlocked } from './rooms';
import { printOf } from './groups';
import type { TalkMessage } from './types';

const say = (id: string, from: string, people: string[], timestamp: number, more: Partial<TalkMessage> = {}): TalkMessage =>
  ({ id, from, people, content: id, timestamp, protocol: 'nip17', reactions: [], ...more });

const talk = [
  say('3', 'me', ['ana', 'bob'], 3, { subject: 'Trip to Oradea' }),
  say('1', 'ana', ['bob', 'ana'], 1, { subject: 'Trip' }),
  say('2', 'ana', ['ana'], 2),
  say('4', 'bob', ['ana', 'bob'], 4),
];

describe('roomsOf', () => {
  it('keeps a group apart from its people, whatever their order, with its newest name', () => {
    const rooms = roomsOf(talk, 'me');
    expect(rooms.map(r => r.id)).toEqual(['ana,bob', 'ana']);
    expect(rooms[0]).toMatchObject({ people: ['ana', 'bob'], subject: 'Trip to Oradea', lastMessage: { id: '4' } });
    expect(rooms[0].messages.map(m => m.id)).toEqual(['1', '3', '4']);
    expect(roomId(['bob', 'ana', 'bob'])).toBe('ana,bob');
  });
});

describe('a group that grows', () => {
  const sign = (n: string, from?: string) => ({ group: { id: n.repeat(32), ...(from ? { from } : {}) } });
  const old = [say('1', 'ana', ['ana', 'bob'], 1, { subject: 'Trip' }), say('2', 'me', ['ana', 'bob'], 2)];
  const print = printOf(['ana', 'bob', 'me']);
  const grown = say('3', 'ana', ['ana', 'bob', 'dan'], 3, { ...sign('1', print), added: ['dan'] });
  const ids = (messages: TalkMessage[], me = 'me') => roomsOf(messages, me).map(r => [r.id, r.people.join(), r.messages.map(m => m.id).join()]);

  it('stays one, with what was said before, also for messages of other apps to the old or the new people', () => {
    const talk = [...old, grown, say('4', 'bob', ['ana', 'bob', 'dan'], 4), say('5', 'bob', ['ana', 'bob'], 5), say('6', 'dan', ['ana', 'bob', 'dan'], 6, sign('1', print))];
    expect(ids(talk)).toEqual([['ana,bob', 'ana,bob,dan', '1,2,3,4,5,6']]);
    expect(ids([...talk].reverse())).toEqual(ids(talk));
    expect(roomsOf(talk, 'me')[0]).toMatchObject({ ids: ['ana,bob', `g:${'1'.repeat(32)}`], group: sign('1', print).group });
  });

  it('is found also when its beginning is not here, or comes later', () => {
    expect(ids([grown])).toEqual([['ana,bob', 'ana,bob,dan', '3']]);
    expect(ids([grown, say('9', 'bob', ['ana', 'bob'], 9)])).toEqual([['ana,bob', 'ana,bob,dan', '3,9']]);
  });

  it('is one for whoever is new, who sees it from that message on', () => {
    const forDan = [{ ...grown, people: ['ana', 'bob', 'me'], added: ['me'], group: { id: '1'.repeat(32), from: printOf(['ana', 'bob', 'eve']) } }];
    expect(ids(forDan)).toEqual([[`g:${'1'.repeat(32)}`, 'ana,bob', '3']]);
  });

  it('stays one when two people add someone at the same time', () => {
    const other = say('4', 'bob', ['ana', 'bob', 'eve'], 4, { ...sign('2', print), added: ['eve'] });
    expect(ids([...old, grown, other])).toEqual([['ana,bob', 'ana,bob,dan,eve', '1,2,3,4']]);
    expect(ids([grown, other])).toEqual([['ana,bob', 'ana,bob,dan,eve', '3,4']]);
  });

  it('says who came in, also when the message keeps quiet about it or names somebody else', () => {
    const quiet = say('4', 'ana', ['ana', 'bob', 'spy'], 1.5, sign('1', print));
    const room = roomsOf([...old, grown, quiet], 'me')[0];
    expect(room.messages.find(m => m.id === '4')?.joined).toEqual(['spy']);
    expect(room.messages.find(m => m.id === '3')?.joined).toEqual(['dan']);
    const lie = { ...grown, added: ['bob'] };
    expect(roomsOf([...old, lie], 'me')[0].messages.at(-1)?.joined).toEqual(['dan']);
    expect(newSince(room, 'me')).toEqual(['dan', 'spy']);
    expect(newSince(roomsOf([...old, grown, say('7', 'me', ['ana', 'bob', 'dan'], 7, sign('1', print))], 'me')[0], 'me')).toEqual([]);
    expect(newSince(roomsOf([old[0], grown], 'me')[0], 'me')).toEqual([]); // the user never wrote here
  });

  it('lets nobody in on the word of a blocked person, nor more than there is room for', () => {
    expect(roomsOf([...old, grown], 'me', new Set(['ana']))[0].people).toEqual(['ana', 'bob']);
    const crowd = say('4', 'ana', ['ana', 'bob', ...Array.from({ length: 12 }, (_, i) => `p${i}`)], 4, sign('1', print));
    const [room] = roomsOf([...old, crowd], 'me');
    expect(room.people).toEqual(['ana', 'bob']);
    expect(room.messages).toHaveLength(3);
  });

  it('takes nobody who is not in it', () => {
    const sly = say('4', 'mallory', ['ana', 'bob', 'mallory'], 4, { ...sign('1', print), added: ['mallory'] });
    const rooms = ids([...old, grown, sly]);
    expect(rooms).toHaveLength(2);
    expect(rooms[1]).toEqual(['ana,bob', 'ana,bob,dan', '1,2,3']);
    // not with another sign either, nor with a false date
    const early = say('0', 'mallory', ['ana', 'bob', 'mallory'], 0, { ...sign('3', print), added: ['mallory'] });
    expect(ids([early, ...old, grown]).find(r => r[0] === 'ana,bob')).toEqual(['ana,bob', 'ana,bob,dan', '1,2,3']);
  });

  it('leaves room for a new group with the people it once had', () => {
    const again = say('5', 'me', ['ana', 'bob'], 5, sign('4'));
    const answer = say('6', 'ana', ['ana', 'bob'], 6);
    const rooms = roomsOf([...old, grown, again, answer], 'me');
    expect(rooms.map(r => r.messages.map(m => m.id).join())).toEqual(['5,6', '1,2,3']);
    expect(roomWith(rooms, ['bob', 'ana'])?.id).toBe(`g:${'4'.repeat(32)}`);
    expect(roomWith(rooms, ['ana', 'bob', 'dan'])?.id).toBe('ana,bob');
  });
});

describe('withoutBlocked', () => {
  it('takes out the conversation with a blocked person, and in a group only their messages', () => {
    const rooms = withoutBlocked(roomsOf(talk, 'me'), new Set(['ana']));
    expect(rooms.map(r => r.id)).toEqual(['ana,bob']);
    expect(rooms[0].messages.map(m => m.id)).toEqual(['3', '4']);
    expect(withoutBlocked(roomsOf([talk[1]], 'me'), new Set(['ana']))).toEqual([]);
  });
});
