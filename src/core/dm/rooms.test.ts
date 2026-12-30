import { describe, expect, it } from 'vitest';
import { roomId, roomsOf, withoutBlocked } from './rooms';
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
    const rooms = roomsOf(talk);
    expect(rooms.map(r => r.id)).toEqual(['ana,bob', 'ana']);
    expect(rooms[0]).toMatchObject({ people: ['ana', 'bob'], subject: 'Trip to Oradea', lastMessage: { id: '4' } });
    expect(rooms[0].messages.map(m => m.id)).toEqual(['1', '3', '4']);
    expect(roomId(['bob', 'ana', 'bob'])).toBe('ana,bob');
  });
});

describe('withoutBlocked', () => {
  it('takes out the conversation with a blocked person, and in a group only their messages', () => {
    const rooms = withoutBlocked(roomsOf(talk), new Set(['ana']));
    expect(rooms.map(r => r.id)).toEqual(['ana,bob']);
    expect(rooms[0].messages.map(m => m.id)).toEqual(['3', '4']);
    expect(withoutBlocked(roomsOf([talk[1]]), new Set(['ana']))).toEqual([]);
  });
});
