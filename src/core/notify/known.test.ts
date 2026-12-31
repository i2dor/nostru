import { beforeEach, describe, expect, it, vi } from 'vitest';
import { addKnown, askFrom, getKnown, getShown, LATE_SECONDS, setShown } from './known';

let store: Record<string, unknown> = {};
vi.stubGlobal('chrome', { storage: { local: { get: async (k: string) => ({ [k]: store[k] }), set: async (values: Record<string, unknown>) => { Object.assign(store, values); } } } });
beforeEach(() => { store = {}; });

describe('what Nostru told about already', () => {
  it('asks again for the last day, since a zap can arrive after something newer', () => {
    expect(askFrom({ from: 0, ids: [] }, 1_000_000)).toBe(1_000_000 - LATE_SECONDS);
  });

  it('never goes behind the first look', () => {
    expect(askFrom({ from: 999_000, ids: [] }, 1_000_000)).toBe(999_001);
  });

  it('keeps each one once, for each account, and the newest when there are many', async () => {
    expect(await getKnown('me')).toBe(null);
    await addKnown('me', { from: 5, ids: ['a', 'b'] }, ['b', 'c']);
    expect(await getKnown('me')).toEqual({ from: 5, ids: ['a', 'b', 'c'] });
    expect(await getKnown('other')).toBe(null);
    await addKnown('me', { from: 5, ids: ['old'] }, Array.from({ length: 2000 }, (_, i) => `n${i}`));
    const ids = (await getKnown('me'))?.ids ?? [];
    expect([ids.length, ids[0]]).toEqual([2000, 'n0']);
  });

  it('remembers what was on the screen', async () => {
    expect(await getShown('me')).toEqual([]);
    await setShown('me', ['x', 'y']);
    expect(await getShown('me')).toEqual(['x', 'y']);
  });
});
