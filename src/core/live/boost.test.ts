import { describe, expect, it } from 'vitest';
import { bubbleMs, readReaction, readZap, staying, staysMinutes, type LiveZap } from './boost';

const ADDRESS = `30311:${'aa'.repeat(32)}:one`;
const WALLET = 'ee'.repeat(32);
const request = (tags: string[][]) => ({ id: 'r', kind: 9734, pubkey: 'bb'.repeat(32), content: ' Great! ', created_at: 1, tags, sig: '' });
const receipt = (tags: string[][], pubkey = WALLET) => ({ id: 'z', pubkey, created_at: 100, tags: [['description', JSON.stringify(request(tags))]] });
const how = { address: ADDRESS, posts: ['post'], key: WALLET as string | null, isSigned: () => true, satsOf: () => 2100 };

describe('a zap in a live', () => {
  it('counts for the live, and for a post of the host about it', () => {
    const zap = { id: 'z', by: 'bb'.repeat(32), sats: 2100, words: 'Great!', at: 100 };
    expect(readZap(receipt([['a', ADDRESS]]), how)).toEqual(zap);
    expect(readZap(receipt([['e', 'post']]), how)).toEqual(zap);
    expect(readZap(receipt([['e', 'another']]), how)).toBeNull();
  });

  it('is not taken from someone who is not the wallet of the host, or without a signature', () => {
    expect(readZap(receipt([['a', ADDRESS]], 'cc'.repeat(32)), how)).toBeNull();
    expect(readZap(receipt([['a', ADDRESS]], 'cc'.repeat(32)), { ...how, key: null })).not.toBeNull();
    expect(readZap(receipt([['a', ADDRESS]]), { ...how, isSigned: () => false })).toBeNull();
    expect(readZap(receipt([['a', ADDRESS]]), { ...how, satsOf: () => null })).toBeNull();
  });

  it('is seen longer the larger it is', () => {
    expect([21, 1_000, 10_000].map(bubbleMs)).toEqual([5_000, 8_000, 12_000]);
    expect([999, 1_000, 5_000, 21_000, 500_000].map(staysMinutes)).toEqual([0, 2, 5, 20, 60]);
    const zap = (id: string, sats: number, at: number): LiveZap => ({ id, sats, at, by: '', words: '' });
    const all = [zap('small', 21, 1000), zap('old', 1_000, 800), zap('one', 1_000, 1000), zap('big', 5_000, 900)];
    expect(staying(all, 1010).map(z => z.id)).toEqual(['big', 'one']);
  });
});

describe('a reaction', () => {
  it('is one of a few', () => {
    expect(readReaction('🔥')).toBe('🔥');
    for (const said of ['x', '', null, 3, { a: 1 }, '🔥🔥']) expect(readReaction(said)).toBeNull();
  });
});
