import { describe, expect, it } from 'vitest';
import { EMOJIS, findEmojis } from './list';

describe('the emojis', () => {
  it('are there once each, with words to find them by', () => {
    const all = EMOJIS.flatMap(group => group.emojis);
    const twice = all.map(e => e.sign).filter((sign, i, signs) => signs.indexOf(sign) !== i);
    expect(twice).toEqual([]);
    expect(all.filter(e => !e.sign || !/^[a-z0-9 ]+$/.test(e.words))).toEqual([]);
    expect(all.length).toBeGreaterThan(400);
  });

  it('come by the start of a word, best first', () => {
    expect(findEmojis('zap')[0].sign).toBe('⚡');
    expect(findEmojis('Heart orange').map(e => e.sign)).toEqual(['🧡']);
    expect(findEmojis('coff').map(e => e.sign)).toContain('☕');
    expect(findEmojis('🧉').map(e => e.words)).toEqual(['mate']);
    expect(findEmojis('  ')).toEqual([]);
    expect(findEmojis('qwertz')).toEqual([]);
  });
});
