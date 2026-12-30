import { beforeEach, describe, expect, it, vi } from 'vitest';
import { dueReminders, keepReminders, REMINDER_ALARM, tellReminders } from './reminders';

const store: Record<string, unknown> = {};
const set = vi.fn(async (o: object) => { Object.assign(store, o); });
const alarms = { create: vi.fn(async () => {}), clear: vi.fn(async () => true) };
beforeEach(() => {
  for (const k of Object.keys(store)) delete store[k];
  vi.clearAllMocks();
  vi.stubGlobal('chrome', { alarms, storage: { local: { get: async (k: string) => (k in store ? { [k]: store[k] } : {}), set } } });
});

describe('when Chrome says that a note waits', () => {
  it('says each one once, and sets the alarm for the next', async () => {
    await keepReminders('me', [200, 300, 200], 100);
    const tell = vi.fn();
    await tellReminders(['me', 'other'], tell, () => 150);
    expect(tell).not.toHaveBeenCalled();
    expect(alarms.create).toHaveBeenLastCalledWith(REMINDER_ALARM, { when: 200_000 });
    await Promise.all([tellReminders(['me'], tell, () => 200), tellReminders(['me'], tell, () => 201)]);
    expect(tell.mock.calls).toEqual([[1]]);
    expect(alarms.create).toHaveBeenLastCalledWith(REMINDER_ALARM, { when: 300_000 });
    await tellReminders(['me'], tell, () => 999); // Chrome was closed at that time
    expect(tell.mock.calls).toEqual([[1], [1]]);
    expect(alarms.clear).toHaveBeenCalledWith(REMINDER_ALARM);
  });

  it('is silent about what was long past when it first saw it, but counts it as due', async () => {
    await keepReminders('me', [50], 100);
    const tell = vi.fn();
    await tellReminders(['me'], tell, () => 150);
    expect(tell).not.toHaveBeenCalled();
    expect(await dueReminders('me', 150)).toBe(1);
  });

  it('writes nothing when nothing changed, and forgets what is done', async () => {
    await keepReminders('me', []);
    expect(set).not.toHaveBeenCalled();
    await keepReminders('me', [200, 300], 100);
    await keepReminders('me', [300, 200], 120);
    expect(set).toHaveBeenCalledTimes(1);
    await keepReminders('me', [], 130);
    expect(await dueReminders('me', 999)).toBe(0);
  });
});
