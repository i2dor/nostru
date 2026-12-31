import { beforeEach, describe, expect, it, vi } from 'vitest';
import { lastAnswered, waitingNow, watchSites, watchWaiting, whileSiteWaits, whileWaiting, type Waiting } from './waiting';

let session: Record<string, unknown> = {};
const listeners = new Set<(changes: object) => void>();
beforeEach(() => {
  session = {};
  listeners.clear();
  vi.stubGlobal('chrome', { storage: { session: {
    get: async (key: string) => ({ [key]: session[key] }),
    set: async (what: Record<string, unknown>) => { Object.assign(session, what); for (const l of listeners) l(Object.fromEntries(Object.entries(what).map(([k, newValue]) => [k, { newValue }]))); },
    onChanged: { addListener: (l: (changes: object) => void) => listeners.add(l), removeListener: (l: (changes: object) => void) => listeners.delete(l) },
  } } });
});

describe('waiting for the phone', () => {
  it('notes what is asked until the answer comes', async () => {
    const tell = vi.fn();
    const end = watchWaiting(tell);
    let answer = (_: string) => {};
    const work = whileWaiting('sign:1', () => new Promise<string>(resolve => { answer = resolve; }));
    expect(waitingNow()).toMatchObject([{ action: 'sign:1' }]);
    const { id } = waitingNow()[0];
    expect(lastAnswered()).not.toBe(id);
    answer('signed');
    expect(await work).toBe('signed');
    expect(lastAnswered()).toBe(id);
    expect(waitingNow()).toEqual([]);
    expect(tell).toHaveBeenCalledTimes(2);
    end();
  });

  it('forgets it when the phone refuses, and when the user stops', async () => {
    await expect(whileWaiting('encrypt', () => Promise.reject(new Error('no')))).rejects.toThrow('no');
    const first = whileWaiting('sign:1', () => new Promise(() => {}));
    const second = whileWaiting('decrypt', async () => 'opened');
    waitingNow()[0].stop!();
    const { id } = waitingNow()[0];
    await expect(first).rejects.toThrow('You stopped');
    expect(lastAnswered()).not.toBe(id);
    expect(await second).toBe('opened');
    expect(waitingNow()).toEqual([]);
  });

  it('tells the pages what a website waits for, and leaves old notes out', async () => {
    session['nostru:phoneAsked'] = { old: { action: 'sign:1', site: 'gone.test', at: Date.now() - 200_000 } };
    let now: Waiting[] = [];
    const end = watchSites(waiting => { now = waiting; });
    let answer = () => {};
    const work = whileSiteWaits('site.test', 'sign:7', () => new Promise<void>(resolve => { answer = resolve; }));
    await vi.waitFor(() => expect(now).toMatchObject([{ site: 'site.test', action: 'sign:7' }]));
    answer();
    await work;
    await vi.waitFor(() => expect(now).toEqual([]));
    end();
  });
});
