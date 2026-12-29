import { describe, it, expect } from 'vitest';
import { findText, isFindShortcut } from './findText';

describe('findText', () => {
  it('ignores case and accents', () => {
    expect(findText(['Știri despre Bitcoin'], 'stiri')).toEqual([{ startNode: 0, startOffset: 0, endNode: 0, endOffset: 5 }]);
    expect(findText(['a s\u0326tire'], 'știre')).toEqual([{ startNode: 0, startOffset: 2, endNode: 0, endOffset: 8 }]);
  });

  it('finds text that is split between parts of the page', () => {
    expect(findText(['bit', 'coin and BITCOIN'], 'bitcoin')).toEqual([
      { startNode: 0, startOffset: 0, endNode: 1, endOffset: 4 },
      { startNode: 1, startOffset: 9, endNode: 1, endOffset: 16 },
    ]);
  });

  it('counts an emoji as the page does', () => {
    expect(findText(['\u{1F600} nostr'], 'nostr')).toEqual([{ startNode: 0, startOffset: 3, endNode: 0, endOffset: 8 }]);
  });

  it('does not overlap, stops at the limit and finds nothing for spaces', () => {
    expect(findText(['aaaa'], 'aa').length).toBe(2);
    expect(findText(['aaaa'], 'a', 3).length).toBe(3);
    expect(findText(['abc'], '  ')).toEqual([]);
    expect(findText(['abc'], 'x')).toEqual([]);
  });
});

describe('isFindShortcut', () => {
  it('is Cmd+F on a Mac and Ctrl+F elsewhere', () => {
    const cmdF = { key: 'f', metaKey: true, ctrlKey: false, altKey: false, shiftKey: false };
    expect(isFindShortcut(cmdF, true)).toBe(true);
    expect(isFindShortcut(cmdF, false)).toBe(false);
    expect(isFindShortcut({ ...cmdF, metaKey: false, ctrlKey: true }, false)).toBe(true);
    expect(isFindShortcut({ ...cmdF, key: 'g' }, true)).toBe(false);
  });
});
