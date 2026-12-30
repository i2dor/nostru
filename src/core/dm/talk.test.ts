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

describe('groupReactions', () => {
  it('counts people, not reactions, and knows which ones are mine', () => {
    const all = [{ emoji: '👍', from: me, id: '1' }, { emoji: '👍', from: me, id: '2' }, { emoji: '👍', from: ana, id: '3' }, { emoji: '😂', from: ana, id: '4' }];
    expect(groupReactions(all, me)).toEqual([{ emoji: '👍', people: [me, ana], mine: ['1', '2'] }, { emoji: '😂', people: [ana], mine: [] }]);
  });
});
