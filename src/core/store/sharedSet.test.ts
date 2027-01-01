import { describe, expect, it, vi } from 'vitest';

type Listener = (changes: Record<string, { newValue?: unknown }>) => void;
const listeners = new Set<Listener>();
vi.stubGlobal('chrome', { storage: { local: { onChanged: {
  addListener: (l: Listener) => listeners.add(l),
  removeListener: (l: Listener) => listeners.delete(l),
} } } });

import { sharedSet, watchSet } from './sharedSet';

const soon = () => new Promise(resolve => setTimeout(resolve, 0));

describe('a saved list that many cards look at', () => {
  it('is read once, and every card hears of a change', async () => {
    const load = vi.fn(async () => ['a']);
    const one = vi.fn();
    const two = vi.fn();
    const leave = [watchSet('mutes:me', load, one), watchSet('mutes:me', load, two)];
    await soon();
    expect(load).toHaveBeenCalledTimes(1);
    expect(listeners.size).toBe(1);
    expect([...sharedSet('mutes:me')]).toEqual(['a']);
    for (const tell of listeners) tell({ 'mutes:me': { newValue: ['a', 'b'] }, 'mutes:other': { newValue: [] } });
    expect([...sharedSet('mutes:me')]).toEqual(['a', 'b']);
    expect(one).toHaveBeenCalledTimes(2);
    expect(two).toHaveBeenCalledTimes(2);
    leave.forEach(go => go());
    expect(listeners.size).toBe(0);
    expect(sharedSet('mutes:me').size).toBe(0);
  });

  it('never takes an older answer over a change, nor the list of another account', async () => {
    let answer: (list: string[]) => void = () => {};
    const leave = watchSet('mutes:me', () => new Promise(resolve => { answer = resolve; }), () => {});
    for (const tell of listeners) tell({ 'mutes:me': { newValue: ['new'] } });
    answer(['old']);
    await soon();
    expect([...sharedSet('mutes:me')]).toEqual(['new']);
    expect(sharedSet('mutes:other').size).toBe(0);
    leave();
  });
});
