import { describe, it, expect, vi } from 'vitest';
import { newestBlock, scanParts } from './scanRange';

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

describe('newestBlock', () => {
  it('reads the height, and says so when it cannot', async () => {
    const fetchMock = vi.fn(async () => ({ ok: true, text: async () => '930123' }));
    vi.stubGlobal('fetch', fetchMock);
    expect(await newestBlock('https://mempool.space/')).toBe(930123);
    expect(fetchMock).toHaveBeenCalledWith('https://mempool.space/api/blocks/tip/height');
    vi.stubGlobal('fetch', vi.fn(async () => ({ ok: true, text: async () => 'busy' })));
    await expect(newestBlock('https://mempool.space')).rejects.toThrow('tip height');
  });
});
