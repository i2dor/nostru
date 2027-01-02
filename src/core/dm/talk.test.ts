import { describe, expect, it } from 'vitest';
import { groupReactions, talkOf } from './talk';
import type { DecryptedMessage } from './types';

const me = 'me', ana = 'ana';
let time = 0;
const item = (id: string, from: string, content: string, more: Partial<DecryptedMessage> = {}): DecryptedMessage =>
  ({ id, from, people: [ana], content, timestamp: ++time, protocol: 'nip17', ...more });
const reaction = (id: string, from: string, emoji: string, about: string) => item(id, from, emoji, { type: 'reaction', about: [about] });

describe('talkOf', () => {
  it('puts a reaction on its message, whichever came first', () => {
    const talk = talkOf([reaction('r1', me, '😂', 'm1'), item('m1', ana, 'hi'), reaction('r2', ana, '+', 'm1')], me);
    expect(talk).toHaveLength(1);
    expect(talk[0].reactions).toEqual([{ emoji: '😂', from: me, id: 'r1' }, { emoji: '👍', from: ana, id: 'r2' }]);
  });

  it('leaves out reactions of others, to nothing, and those that are no emoji', () => {
    const talk = talkOf([item('m1', ana, 'hi'), reaction('r1', 'eve', '😂', 'm1'), reaction('r2', me, '😂', 'nowhere'), reaction('r3', ana, 'x'.repeat(200), 'm1')], me);
    expect(talk[0].reactions).toEqual([]);
  });

  it('takes reactions from everyone in a group', () => {
    const talk = talkOf([item('m1', ana, 'hi', { people: [ana, 'bob'] }), reaction('r1', 'bob', '😂', 'm1'), reaction('r2', 'eve', '😂', 'm1')], me);
    expect(talk[0].reactions.map(r => r.from)).toEqual(['bob']);
  });

  it('lets people take back only what they wrote', () => {
    const items = [item('m1', ana, 'one'), item('m2', me, 'two'), reaction('r1', me, '❤️', 'm1')];
    const back = (from: string, ...about: string[]) => item(`d-${from}-${about.join()}`, from, '', { type: 'deletion', about });
    expect(talkOf([...items, back(ana, 'm1', 'm2')], me).map(m => m.id)).toEqual(['m2']);
    expect(talkOf([...items, back(me, 'r1')], me)[0].reactions).toEqual([]);
    expect(talkOf([...items, back(ana, 'r1')], me)[0].reactions).toHaveLength(1);
  });
});

describe('a message that was written again', () => {
  const old = item('a1', ana, 'helo'), now = item('a2', ana, 'hello', { edited: 'a1' });
  it('stands in the place of the old one, with what was said about that', () => {
    const talk = talkOf([old, now, reaction('r1', me, '😂', 'a1'), item('m3', me, 'yes', { about: ['a1'] })], me);
    expect(talk.map(m => [m.id, m.content])).toEqual([['a2', 'hello'], ['m3', 'yes']]);
    expect(talk[0]).toMatchObject({ was: ['a1'], reactions: [{ id: 'r1' }] });
    expect(talk[1].about).toEqual(['a2']);
  });

  it('works twice, also when the old one is gone from the relays', () => {
    const talk = talkOf([item('a3', ana, 'hello!', { edited: 'a2' }), now, reaction('r1', me, '😂', 'a1')], me);
    expect(talk.map(m => m.id)).toEqual(['a3']);
    expect(talk[0].reactions).toHaveLength(1);
    expect(new Set(talk[0].was)).toEqual(new Set(['a1', 'a2']));
  });

  it('does not bring the old one back when it is taken back', () => {
    expect(talkOf([old, now, item('d', ana, '', { type: 'deletion', about: ['a2'] })], me)).toEqual([]);
  });

  it('never replaces what another person wrote, and does not run in circles', () => {
    expect(talkOf([old, item('x', 'eve', 'no', { edited: 'a1' })], me).map(m => m.id)).toEqual(['a1', 'x']);
    expect(talkOf([item('p', ana, '1', { edited: 'q' }), item('q', ana, '2', { edited: 'p' })], me).length).toBeLessThan(2);
  });
});

describe('a long chain of edits', () => {
  it('is followed once, and keeps nobody waiting', () => {
    const chain = Array.from({ length: 6000 }, (_, i) => item(`m${i}`, ana, `${i}`, i ? { edited: `m${i - 1}` } : {}));
    const started = Date.now();
    const [last, ...more] = talkOf(chain, me);
    expect(Date.now() - started).toBeLessThan(700);
    expect(more).toEqual([]);
    expect(last).toMatchObject({ id: 'm5999' });
    expect(last.was).toHaveLength(5999);
  });
});

describe('groupReactions', () => {
  it('counts people, not reactions, and knows which ones are mine', () => {
    const all = [{ emoji: '👍', from: me, id: '1' }, { emoji: '👍', from: me, id: '2' }, { emoji: '👍', from: ana, id: '3' }, { emoji: '😂', from: ana, id: '4' }];
    expect(groupReactions(all, me)).toEqual([{ emoji: '👍', people: [me, ana], mine: ['1', '2'] }, { emoji: '😂', people: [ana], mine: [] }]);
  });
});
