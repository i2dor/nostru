import { describe, it, expect } from 'vitest';
import { inScope, without } from './narrow';

const people = Array.from({ length: 1200 }, (_, i) => i.toString(16).padStart(64, '0'));

describe('inScope', () => {
  const filter = { kinds: [1], search: 'x', limit: 50 };

  it('asks about everyone, or only about these people, in parts that relays accept', () => {
    expect(inScope(filter, 'everyone', null)).toEqual([filter]);
    const parts = inScope(filter, 'network', people)!;
    expect(parts.map(p => p.authors?.length)).toEqual([250, 250, 250, 250]);
    expect(parts[0]).toMatchObject(filter);
  });

  it('asks nothing while the list is missing, and never replaces a typed author', () => {
    expect(inScope(filter, 'follows', null)).toBeNull();
    expect(inScope(filter, 'follows', [])).toBeNull();
    const one = { ...filter, authors: [people[7]] };
    expect(inScope(one, 'follows', people)).toEqual([one]);
  });
});

describe('without', () => {
  const posts = [
    { content: 'Bitcoin is up', tags: [] },
    { content: 'Lunch', tags: [['t', 'food']] },
    { content: 'x', tags: [['title', 'On BITCOIN']] },
  ];

  it('leaves out posts with any of the words, also in the title and the hashtags', () => {
    expect(without(posts, 'bitcoin, food')).toEqual([]);
    expect(without(posts, 'bitcoin')).toEqual([posts[1]]);
    expect(without(posts, '  ')).toEqual(posts);
  });
});
