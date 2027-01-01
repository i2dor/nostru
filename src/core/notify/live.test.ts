import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { Listener } from '../dm/socket';
import { stayOnLine, together, type Line } from './live';

beforeEach(() => { vi.useFakeTimers(); });
afterEach(() => { vi.useRealTimers(); });

// A relay that answers, until it is told not to
function relay() {
  const calls: Listener[] = [];
  const sent: unknown[][] = [];
  const state = { calls, sent, mute: false, ended: 0, on: (() => () => {}) as Line };
  state.on = on => {
    calls.push(on);
    on.onOpen?.(words => { sent.push(words); if (!state.mute) on.onAnswer?.(); });
    return () => { state.ended++; };
  };
  return state;
}

it('keeps the background awake with a word every 20 seconds, to one relay after the other', async () => {
  const [a, b] = [relay(), relay()];
  const live = stayOnLine([a.on, b.on]);
  await vi.advanceTimersByTimeAsync(80_000);
  expect([a.sent.length, b.sent.length]).toEqual([2, 2]);
  live.stop();
  await vi.advanceTimersByTimeAsync(80_000);
  expect([a.sent.length, b.sent.length]).toEqual([2, 2]);
  expect([a.ended, b.ended]).toEqual([1, 1]);
});

it('opens a line again that ended, later each time, and at once when the computer wakes', async () => {
  const a = relay();
  const live = stayOnLine([a.on]);
  a.calls[0].onGone?.();
  await vi.advanceTimersByTimeAsync(2900);
  expect(a.calls).toHaveLength(1);
  await vi.advanceTimersByTimeAsync(200);
  expect(a.calls).toHaveLength(2);
  a.calls[1].onGone?.();
  await vi.advanceTimersByTimeAsync(3100);
  expect(a.calls).toHaveLength(2);
  live.wake();
  expect(a.calls).toHaveLength(3);
  await vi.advanceTimersByTimeAsync(15_000);
  live.wake(); // it is open
  expect(a.calls).toHaveLength(3);
  live.stop();
  a.calls[2].onGone?.();
});

it('leaves a line that is silent, and the others keep their turn', async () => {
  const [dead, good] = [relay(), relay()];
  dead.mute = true;
  const live = stayOnLine([dead.on, good.on]);
  await vi.advanceTimersByTimeAsync(20_000); // asked
  await vi.advanceTimersByTimeAsync(40_000); // no answer by its next turn
  expect(dead.ended).toBe(1);
  expect(good.sent).toHaveLength(2);
  await vi.advanceTimersByTimeAsync(3100);
  expect(dead.calls).toHaveLength(2);
  live.stop();
});

it('hands over together what comes within a moment', async () => {
  const use = vi.fn();
  const give = together<number>(use);
  give(1);
  give(2);
  await vi.advanceTimersByTimeAsync(400);
  give(3);
  await vi.advanceTimersByTimeAsync(400);
  expect(use.mock.calls).toEqual([[[1, 2]], [[3]]]);
});
