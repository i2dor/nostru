import { describe, expect, it } from 'vitest';
import { popupsFor } from './popups';

const post = (id: string, kind = 1, tags: string[][] = [], content = 'Hello') => ({ id, pubkey: 'abcdef0123456789', kind, content, tags });

describe('popupsFor', () => {
  it('says what happened', () => {
    expect(popupsFor([post('a'), post('b', 1, [['q', 'x', '', 'me']]), post('c', 7, [], '+')], 1, 'me', 5)).toEqual([
      { id: 'dm-5', title: 'New message', message: 'You have a new private message' },
      { id: 'a', title: 'New answer or mention', message: 'Hello' },
      { id: 'b', title: 'Someone quoted you', message: 'Hello' },
      { id: 'c', title: 'New reaction', message: '+ from abcdef01...' },
    ]);
  });

  it('puts many into one, and shows none when there is nothing', () => {
    const many = popupsFor(['a', 'b', 'c', 'd'].map(id => post(id)), 0, 'me', 5);
    expect(many).toEqual([{ id: 'many-5', title: '4 new notifications', message: 'Open Nostru to see them' }]);
    expect(popupsFor([], 0, 'me', 5)).toEqual([]);
  });
});
