import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { NostrEvent } from 'nostr-tools';
import { getScheduled, schedule, SCHEDULED_ALARM, sendScheduled, setScheduledAlarm, TOO_LATE, unschedule } from './scheduled';

const store: Record<string, unknown> = {};
const alarms = { create: vi.fn(async () => {}), clear: vi.fn(async () => true) };
let line: Promise<unknown> = Promise.resolve();
const locks = { request: (_name: string, what: () => Promise<unknown>) => { const work = line.catch(() => {}).then(what); line = work; return work; } };
beforeEach(() => {
  for (const k of Object.keys(store)) delete store[k];
  vi.clearAllMocks();
  vi.stubGlobal('navigator', { locks });
  vi.stubGlobal('chrome', { alarms, storage: { local: {
    get: async (k: string) => (k in store ? { [k]: store[k] } : {}),
    set: async (o: object) => { Object.assign(store, structuredClone(o)); },
    remove: async (k: string) => { delete store[k]; },
  } } });
});

const post = (id: string, at: number) => ({ id: `event-${id}-${at}`, created_at: at, content: id }) as NostrEvent;
const ids = async () => (await getScheduled('me')).map(s => s.id);

describe('posts that wait for their time', () => {
  it('go out when it is time, each one once', async () => {
    await schedule('me', 'b', post('b', 200));
    await schedule('me', 'a', post('a', 100));
    expect(await ids()).toEqual(['a', 'b']);
    await setScheduledAlarm(['me', 'other']);
    expect(alarms.create).toHaveBeenLastCalledWith(SCHEDULED_ALARM, { when: 100_000 });
    const send = vi.fn(async () => 2);
    expect(await sendScheduled(['me'], send, () => 99)).toEqual({ sent: 0, refused: 0, missed: 0 });
    const both = await Promise.all([sendScheduled(['me'], send, () => 100), sendScheduled(['me'], send, () => 100)]);
    expect(both.map(o => o.sent).sort()).toEqual([0, 1]);
    expect(send.mock.calls).toEqual([['me', post('a', 100)]]);
    expect(await ids()).toEqual(['b']);
  });

  it('stay when no relay takes them, and say so once', async () => {
    await schedule('me', 'a', post('a', 100));
    const send = vi.fn(async () => { throw new Error('no network'); });
    const outcomes = [];
    for (let i = 0; i < 3; i++) outcomes.push((await sendScheduled(['me'], send, () => 160)).refused);
    expect(outcomes).toEqual([0, 1, 0]);
    await setScheduledAlarm(['me']); // the regular look tries again, not an alarm that rings at once
    expect(alarms.create).not.toHaveBeenCalled();
    expect((await sendScheduled(['me'], async () => 1, () => 170)).sent).toBe(1);
  });

  it('do not go out more than a day late without asking', async () => {
    await schedule('me', 'a', post('a', 100));
    const send = vi.fn(async () => 1);
    expect((await sendScheduled(['me'], send, () => 101 + TOO_LATE)).missed).toBe(1);
    expect((await sendScheduled(['me'], send, () => 102 + TOO_LATE)).missed).toBe(0);
    expect(send).not.toHaveBeenCalled();
    expect((await getScheduled('me'))[0].missed).toBe(true);
    await schedule('me', 'a', post('a', 999_999)); // another time makes it good again
    expect((await getScheduled('me'))[0].missed).toBeUndefined();
  });

  it('can be taken back until they are out', async () => {
    await schedule('me', 'a', post('a', 100));
    let taken: unknown;
    const send = async () => { taken = unschedule('me', 'a'); return 1; }; // while it is on its way
    await sendScheduled(['me'], send, () => 100);
    expect(await taken).toBeNull();
    await schedule('me', 'b', post('b', 100));
    expect((await unschedule('me', 'b'))?.id).toBe('b');
    expect(store).toEqual({});
  });
});
