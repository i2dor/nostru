import { describe, expect, it } from 'vitest';
import { findFunctions, FUNCTIONS, SETTINGS } from './functions';

const labels = (typed: string) => findFunctions(typed).map(f => f.label);

describe('functions that Search finds', () => {
  it('finds them by their name and by what people call them', () => {
    expect(labels('poll')[0]).toBe('Make a poll');
    expect(labels('Live').slice(0, 2)).toEqual(['Live', 'Go live']);
    expect(labels('nsec')).toContain('Secret key');
    expect(labels('relay')[0]).toBe('Relays');
    expect(labels('theme')[0]).toBe('Theme and color');
    expect(labels('dark')).toEqual(['Theme and color']);
    expect(labels('comment')[0]).toBe('Comment on a web page');
    expect(labels('silent pay')).toEqual(['Wallet']);
  });

  it('stays out of the way of a search for posts and people', () => {
    for (const typed of ['', 'li', '#poll', 'npub1poll', 'nostr:note1x', 'https://relay.com', 'bitcoin price in the last two years', 'zurich']) expect(labels(typed)).toEqual([]);
  });

  it('has every setting once, and no two of the same name', () => {
    const all = FUNCTIONS.map(f => f.label);
    expect(new Set(all).size).toBe(all.length);
    expect(SETTINGS.every(s => FUNCTIONS.includes(s))).toBe(true);
    expect(findFunctions('w', SETTINGS, 1).length).toBeGreaterThan(0);
  });
});
