import { describe, expect, it } from 'vitest';
import { back, close, columns, fitsBeside, fitsTwo, SIDES_REM, goTo, home, keep, open, release, START, type Way } from './way';

const same = (a: string, b: string) => a === b;
const start: Way<string> = START;
const names = (way: Way<string>) => way.opened.map(e => e.state);
const seen = (way: Way<string>, two = true) => { const { left, right } = columns(way, two); return [left?.state ?? 'list', right?.state ?? null]; };

describe('one column', () => {
  it('goes on and back one at a time, and home at once', () => {
    let way = open(start, 'post', 'list', same);
    way = open(way, 'person', way.opened[0].id, same);
    expect(seen(way, false)).toEqual(['person', null]);
    expect(seen(back(way), false)).toEqual(['post', null]);
    expect(seen(home(way), false)).toEqual(['list', null]);
    expect(back(start)).toBe(start);
    expect(home(start)).toBe(start);
  });
});

describe('two columns', () => {
  it('leaves the list at the left and shows the newest at the right', () => {
    let way = open(start, 'post', 'list', same);
    expect(seen(way)).toEqual(['list', 'post']);
    way = open(way, 'person', way.opened[0].id, same);
    expect(seen(way)).toEqual(['list', 'person']);
    expect(names(way)).toEqual(['post', 'person']);
  });

  it('starts a new way from the list, and adds to it from the menu', () => {
    let way = open(open(start, 'post', 'list', same), 'person', 1, same);
    expect(names(open(way, 'me', 'menu', same))).toEqual(['post', 'person', 'me']);
    way = open(way, 'other post', 'list', same);
    expect(names(way)).toEqual(['other post']);
  });

  it('does not load again what is on the screen', () => {
    const way = open(open(start, 'post', 'list', same), 'person', 1, same);
    expect(open(way, 'person', 'list', same)).toBe(way);
    expect(open(way, 'person', 2, same)).toBe(way);
    const kept = keep(way);
    expect(open(kept, 'person', 'list', same)).toBe(kept);
  });

  it('goes back to an earlier one', () => {
    let way = start;
    for (const name of ['post', 'person', 'live']) way = open(way, name, 'menu', same);
    expect(names(goTo(way, way.opened[0].id))).toEqual(['post']);
    expect(goTo(way, 99)).toBe(way);
  });

  it('keeps one open, and the rest opens over the list', () => {
    let way = keep(open(open(start, 'post', 'list', same), 'live', 1, same));
    expect(seen(way)).toEqual(['list', 'live']);
    way = open(way, 'person', way.kept!.id, same);
    expect(seen(way)).toEqual(['person', 'live']);
    way = open(way, 'their post', way.opened[0].id, same);
    expect(names(way)).toEqual(['person', 'their post']);
    expect(seen(home(way))).toEqual(['list', 'live']);
    expect(seen(back(back(way)))).toEqual(['list', 'live']);
  });

  it('lets go of it without losing it, or closes it', () => {
    const way = open(keep(open(start, 'live', 'list', same)), 'post', 'list', same);
    expect(names(release(way))).toEqual(['post', 'live']);
    expect(release(way).kept).toBeNull();
    expect(seen(close(way, way.kept!.id))).toEqual(['list', 'post']);
    expect(seen(close(way, way.opened[0].id))).toEqual(['list', 'live']);
    expect(release(start)).toBe(start);
    expect(keep(start)).toBe(start);
  });

  it('gives every entry its own number', () => {
    let way = start;
    for (const name of ['a', 'b', 'c']) way = open(back(way), name, 'menu', same);
    expect(way.opened[0].id).toBe(3);
  });
});

describe('fitsTwo', () => {
  it('needs two columns as wide as a side panel, and the menu', () => {
    expect(fitsTwo(704, 16, false)).toBe(true);
    expect(fitsTwo(703, 16, false)).toBe(false);
    expect(fitsTwo(704, 16, true)).toBe(false);
    expect(fitsTwo(1440, 20, true)).toBe(true);
    expect(fitsTwo(1000, 20, true)).toBe(false);
  });
});

describe('fitsBeside', () => {
  it('leaves room at both sides, and two columns between', () => {
    expect(fitsBeside(880, 16)).toBe(true);
    expect(fitsBeside(879, 16)).toBe(false);
    expect(fitsTwo(880 - SIDES_REM * 16, 16, false)).toBe(true);
  });
});
