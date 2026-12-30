import { describe, expect, it } from 'vitest';
import { afterClick, closer, fitting, moveBy, zoomTo } from './zoom';

const SCREEN = { width: 1000, height: 500 };
const LARGE = { width: 4000, height: 1000 };
const SMALL = { width: 200, height: 100 };
const start = (picture: typeof LARGE) => ({ scale: fitting(picture, SCREEN), x: 0, y: 0 });

describe('a picture on the whole screen', () => {
  it('starts with all of it on the screen, and never larger than it is', () => {
    expect([LARGE, SMALL].map(p => fitting(p, SCREEN))).toEqual([0.25, 1]);
  });

  it('shows its own size with a click, or is enlarged when it is small, and closes with the next one', () => {
    const large = afterClick(start(LARGE), { x: 0, y: 0 }, LARGE, SCREEN)!;
    expect(large.scale).toBe(1);
    expect(afterClick(large, { x: 0, y: 0 }, LARGE, SCREEN)).toBeNull();
    const small = afterClick(start(SMALL), { x: 0, y: 0 }, SMALL, SCREEN)!;
    expect(small.scale).toBe(4);
    expect(afterClick(small, { x: 0, y: 0 }, SMALL, SCREEN)).toBeNull();
  });

  it('always makes a difference that can be seen', () => {
    expect(closer({ width: 1050, height: 500 }, SCREEN)).toBeCloseTo(1.52);
    expect(closer({ width: 980, height: 400 }, SCREEN)).toBe(2);
  });

  it('keeps what is under the mouse where it is', () => {
    const at = { x: 100, y: 0 };
    const view = zoomTo(start(LARGE), 1, at, LARGE, SCREEN);
    expect((at.x - view.x) / view.scale).toBe(100 / 0.25);
  });

  it('moves to its edges and not past them', () => {
    const view = { scale: 1, x: 0, y: 0 };
    expect(moveBy(view, 9999, -9999, LARGE, SCREEN)).toEqual({ scale: 1, x: 1500, y: -250 });
    expect(moveBy(start(SMALL), 50, 50, SMALL, SCREEN)).toEqual({ scale: 1, x: 0, y: 0 });
  });

  it('gets neither endless nor tiny', () => {
    expect(zoomTo(start(LARGE), 100, { x: 0, y: 0 }, LARGE, SCREEN).scale).toBe(8);
    expect(zoomTo(start(LARGE), 0.001, { x: 0, y: 0 }, LARGE, SCREEN).scale).toBe(0.25);
  });
});
