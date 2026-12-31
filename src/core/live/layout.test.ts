import { describe, expect, it } from 'vitest';
import { fit, HEIGHT, layoutOf, WIDTH, type Tile } from './layout';

const people = (n: number) => Array.from({ length: n }, (_, i) => `p${i}`);
const apart = (a: Tile, b: Tile) => a.x + a.w <= b.x + 0.01 || b.x + b.w <= a.x + 0.01 || a.y + a.h <= b.y + 0.01 || b.y + b.h <= a.y + 0.01;

describe('the picture of a live with guests', () => {
  it('gives one person all of it', () => {
    expect(layoutOf(['a'])).toEqual([{ id: 'a', x: 0, y: 0, w: WIDTH, h: HEIGHT }]);
    expect(layoutOf(['a'], 'a')).toHaveLength(1);
    expect(layoutOf([])).toEqual([]);
  });

  it('shows everyone inside the picture, and nobody over another', () => {
    for (let n = 2; n <= 6; n++) {
      for (const large of [null, 'p1', 'gone']) {
        const tiles = layoutOf(people(n), large);
        expect(tiles.map(t => t.id).sort()).toEqual(people(n));
        for (const t of tiles) {
          expect(t.x >= 0 && t.y >= 0 && t.x + t.w <= WIDTH + 0.01 && t.y + t.h <= HEIGHT + 0.01).toBe(true);
          expect(t.w).toBeGreaterThan(150);
        }
        for (const a of tiles) for (const b of tiles) if (a !== b) expect(apart(a, b)).toBe(true);
      }
    }
  });

  it('gives all the same size, or most of it to one', () => {
    const sizes = new Set(layoutOf(people(5)).map(t => `${Math.round(t.w)}x${Math.round(t.h)}`));
    expect(sizes.size).toBe(1);
    const [first, ...others] = layoutOf(people(4), 'p2');
    expect(first.id).toBe('p2');
    for (const t of others) expect(first.w * first.h).toBeGreaterThan(8 * t.w * t.h);
  });

  it('cuts a camera to its tile, and shows all of a screen', () => {
    const tile = { id: 'a', x: 100, y: 0, w: 400, h: 400 };
    expect(fit(tile, 1600, 800, false)).toEqual({ sx: 400, sy: 0, sw: 800, sh: 800, x: 100, y: 0, w: 400, h: 400 });
    expect(fit(tile, 1600, 800, true)).toEqual({ sx: 0, sy: 0, sw: 1600, sh: 800, x: 100, y: 100, w: 400, h: 200 });
  });
});
