import { describe, it, expect, vi } from 'vitest';
import { blockBefore, newestBlock, scanParts, startOfSearch } from './scanRange';

describe('scanParts', () => {
  it('covers every block once, up to the newest one', () => {
    for (const [from, to] of [[0, 999], [0, 1000], [0, 1001], [840000, 843457], [5, 6]]) {
      const seen: number[] = [];
      for (const [a, b] of scanParts(from, to)) {
        expect(b > a, `${from}-${to}`).toBe(true);
        for (let h = a; h <= b; h++) seen.push(h);
      }
      expect(seen.length).toBe(to - from + 1);
      expect([seen[0], seen[seen.length - 1]]).toEqual([from, to]);
    }
  });

  it('handles one block and a range that ends before it starts', () => {
    expect(scanParts(900000, 900000)).toEqual([[899999, 900000]]);
    expect(scanParts(10, 9)).toEqual([]);
  });
});

describe('blockBefore', () => {
  it('asks for a moment a day before the address was made', async () => {
    const fetchMock = vi.fn(async () => ({ ok: true, json: async () => ({ height: 929976 }) }));
    vi.stubGlobal('fetch', fetchMock);
    expect(await blockBefore(startOfSearch(1798556400))).toBe(929976);
    expect(fetchMock).toHaveBeenCalledWith('https://mempool.space/api/v1/mining/blocks/timestamp/1798470000', undefined);
  });

  it('says so when it cannot find the block, and never starts somewhere else', async () => {
    for (const answer of [{ ok: false }, { ok: true, json: async () => ({}) }]) {
      vi.stubGlobal('fetch', vi.fn(async () => answer));
      await expect(blockBefore(1798470000)).rejects.toThrow('Fill in the birthday height');
    }
  });
});

describe('newestBlock', () => {
  it('reads the height, and says so when it cannot', async () => {
    const fetchMock = vi.fn(async () => ({ ok: true, text: async () => '930123' }));
    vi.stubGlobal('fetch', fetchMock);
    expect(await newestBlock('https://mempool.space/')).toBe(930123);
    expect(fetchMock).toHaveBeenCalledWith('https://mempool.space/api/blocks/tip/height', undefined);
    vi.stubGlobal('fetch', vi.fn(async () => ({ ok: true, text: async () => 'busy' })));
    await expect(newestBlock('https://mempool.space')).rejects.toThrow('tip height');
  });
});
