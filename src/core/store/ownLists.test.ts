import { describe, expect, it } from 'vitest';
import { mergeList } from './ownLists';

describe('a list that other apps change too', () => {
  it('takes out nothing the first time', () => {
    expect(mergeList(['a', 'b'], ['b', 'c'], null)).toEqual(['a', 'b', 'c']);
  });

  it('follows what was added and taken out since the last look', () => {
    expect(mergeList(['a', 'b'], ['b', 'c'], ['a', 'b'])).toEqual(['b', 'c']);
    expect(mergeList([], ['a', 'b'], [])).toEqual(['a', 'b']);
  });

  it('keeps what the user did here meanwhile', () => {
    expect(mergeList(['b', 'new'], ['a', 'b'], ['a', 'b'])).toEqual(['b', 'new']); // took out a, added one
  });
});
