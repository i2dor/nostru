import { describe, expect, it } from 'vitest';
import { newsOf, signOf } from './news';

const notes = (...kinds: number[]) => kinds.map((kind, i) => ({ id: `n${i}`, sign: signOf(kind) }));

describe('newsOf', () => {
  it('names each kind once, in a fixed order', () => {
    expect(newsOf({ notes: [], messages: 2 })).toEqual({ count: 2, kinds: ['message'], words: ['2 new messages'] });
    expect(newsOf({ notes: notes(9735), messages: 0 })).toEqual({ count: 1, kinds: ['zap'], words: ['1 zap'] });
    expect(newsOf({ notes: notes(1, 1111), messages: 0 })).toEqual({ count: 2, kinds: ['answer'], words: ['2 answers or mentions'] });
    expect(newsOf({ notes: notes(6, 16), messages: 0 }).kinds).toEqual(['repost']);
    expect(newsOf({ notes: notes(7, 7, 1), messages: 1 })).toEqual({
      count: 4, kinds: ['message', 'answer', 'reaction'], words: ['1 new message', '1 answer or mention', '2 reactions'],
    });
  });

  it('has nothing to show when all is read', () => {
    expect(newsOf({ notes: [], messages: 0 })).toEqual({ count: 0, kinds: [], words: [] });
  });
});
