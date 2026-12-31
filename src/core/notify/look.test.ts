import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { LOOK, lookForNews, oneAtATime } from './look';

const send = vi.fn(async (_message: unknown) => undefined);
vi.stubGlobal('chrome', { runtime: { sendMessage: send } });
beforeEach(() => { vi.useFakeTimers(); });
afterEach(() => { vi.useRealTimers(); });

describe('asking the background to look', () => {
  it('makes one look of many, and leaves time between two', async () => {
    lookForNews();
    lookForNews();
    await vi.advanceTimersByTimeAsync(2000);
    expect(send.mock.calls).toEqual([[{ type: LOOK }]]);
    lookForNews();
    await vi.advanceTimersByTimeAsync(5000);
    expect(send).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(10_000);
    expect(send).toHaveBeenCalledTimes(2);
  });
});

describe('one look at a time', () => {
  it('looks once more after the one that runs, however many asked', async () => {
    const ends: (() => void)[] = [];
    const look = vi.fn(() => new Promise<void>(resolve => { ends.push(resolve); }));
    const start = oneAtATime(look);
    void start();
    void start();
    void start();
    expect(look).toHaveBeenCalledTimes(1);
    ends[0]();
    await vi.advanceTimersByTimeAsync(0);
    expect(look).toHaveBeenCalledTimes(2);
    ends[1]();
    await vi.advanceTimersByTimeAsync(0);
    expect(look).toHaveBeenCalledTimes(2);
  });
});
