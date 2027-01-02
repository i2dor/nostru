import { describe, it, expect, vi, beforeEach } from 'vitest';

let settings: Record<string, unknown> = {};
let state = 'active';
const remove = vi.fn(async () => {});
const queryState = vi.fn(async () => state);
const setDetectionInterval = vi.fn();
vi.stubGlobal('chrome', {
  storage: { local: { get: vi.fn(async () => ({ settings })) }, session: { remove } },
  idle: { queryState, setDetectionInterval },
});

import { lockIfIdle, watchIdle } from './autoLock';

beforeEach(() => { settings = {}; state = 'active'; vi.clearAllMocks(); });

describe('lockIfIdle', () => {
  it('locks after 15 minutes without use, and when the computer is locked', async () => {
    expect(await lockIfIdle(false)).toBe('no');
    expect(remove).not.toHaveBeenCalled();
    for (state of ['idle', 'locked']) expect(await lockIfIdle(false)).toBe('locked');
    expect(queryState).toHaveBeenCalledWith(900);
    expect(remove).toHaveBeenCalledTimes(2);
    expect(remove).toHaveBeenCalledWith(['nostru:session', 'nostru:openedMessages', 'nostru:readers']);
  });

  it('does not lock while the user is live, unless the screen is locked', async () => {
    state = 'idle';
    expect(await lockIfIdle(false, async () => true)).toBe('later');
    expect(await lockIfIdle(false, async () => false)).toBe('locked');
    state = 'locked';
    expect(await lockIfIdle(false, async () => true)).toBe('locked');
  });

  it('lets a running scan finish, and never locks when turned off', async () => {
    state = 'locked';
    expect(await lockIfIdle(true)).toBe('later');
    settings = { lockAfter: 0 };
    expect(await lockIfIdle(false)).toBe('no');
    expect(remove).not.toHaveBeenCalled();
  });
});

describe('watchIdle', () => {
  it('follows the chosen time, and a value it does not know counts as 15 minutes', async () => {
    settings = { lockAfter: 5 };
    await watchIdle();
    settings = { lockAfter: 'x' };
    await watchIdle();
    expect(setDetectionInterval.mock.calls).toEqual([[300], [900]]);
  });
});
