import { describe, expect, it } from 'vitest';
import { expiryIn, isOver, nextOver, outsideTags, roomsWithout } from './expiry';
import type { Conversation, TalkMessage } from './types';

const room = (id: string, ...times: number[]): Conversation => {
  const messages = times.map(timestamp => ({ id: `${id}${timestamp}`, timestamp, expires: timestamp + 10 }) as TalkMessage);
  return { id, ids: [id], people: [id], subject: '', messages, lastMessage: messages.at(-1) ?? null };
};

describe('messages that go away', () => {
  it('takes the first time that the message or an envelope names, and nothing that is not a time', () => {
    expect(expiryIn([['expiration', '50']], [], [['p', 'x'], ['expiration', '40']])).toBe(40);
    expect(expiryIn([['expiration', '-5']], [['expiration', 'soon']], [['expiration']], [])).toBeUndefined();
  });

  it('puts a somewhat later time on the outside, so that it does not tell when the message was written', () => {
    const times = Array.from({ length: 200 }, () => Number(outsideTags(2000, 1000)[0][1]));
    expect(Math.min(...times)).toBeGreaterThanOrEqual(2000);
    expect(Math.max(...times)).toBeLessThanOrEqual(2100);
    expect(new Set(times).size).toBeGreaterThan(20);
    expect(outsideTags(undefined)).toEqual([]);
  });

  it('knows what is over and what comes next', () => {
    expect([isOver(undefined, 5), isOver(5, 5), isOver(6, 5)]).toEqual([false, true, false]);
    expect(nextOver([{}, { expires: 4 }, { expires: 9 }, { expires: 7 }], 5)).toBe(7);
    expect(nextOver([{}, { expires: 4 }], 5)).toBeNull();
  });

  it('leaves out messages, and conversations without any left, and changes nothing when there is nothing to hide', () => {
    const rooms = [room('a', 1, 30), room('b', 2, 20), room('c', 3)];
    const left = roomsWithout(rooms, m => isOver(m.expires, 35));
    expect(left.map(r => [r.id, r.messages.length, r.lastMessage?.timestamp])).toEqual([['a', 1, 30]]);
    expect(roomsWithout(rooms, () => false)).toBe(rooms);
  });
});
