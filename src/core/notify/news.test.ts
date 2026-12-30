import { existsSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { newsOf, signOf } from './news';

const notes = (...kinds: number[]) => kinds.map((kind, i) => ({ id: `n${i}`, sign: signOf(kind) }));

describe('newsOf', () => {
  it('has a sign for each kind, and a bell for several', () => {
    expect(newsOf({ notes: [], messages: 2 })).toEqual({ count: 2, sign: 'message', words: ['2 new messages'] });
    expect(newsOf({ notes: notes(9735), messages: 0 })).toEqual({ count: 1, sign: 'zap', words: ['1 zap'] });
    expect(newsOf({ notes: notes(1, 1111), messages: 0 })).toEqual({ count: 2, sign: 'answer', words: ['2 answers or mentions'] });
    expect(newsOf({ notes: notes(6, 16), messages: 0 }).sign).toBe('repost');
    expect(newsOf({ notes: notes(7, 7, 1), messages: 1 })).toEqual({
      count: 4, sign: 'news', words: ['1 new message', '1 answer or mention', '2 reactions'],
    });
  });

  it('has nothing to show when all is read', () => {
    expect(newsOf({ notes: [], messages: 0 })).toEqual({ count: 0, sign: null, words: [] });
  });

  it('has a picture for every sign, also for a page with comments', () => {
    for (const sign of ['message', 'zap', 'answer', 'reaction', 'repost', 'news']) {
      for (const name of [`${sign}-16`, `${sign}-32`, `${sign}-on-page-16`, `${sign}-on-page-32`]) {
        expect(existsSync(`public/icon/sign/${name}.png`), name).toBe(true);
      }
    }
    expect(existsSync('public/icon/sign/comments-16.png') && existsSync('public/icon/sign/comments-32.png')).toBe(true);
  });
});
