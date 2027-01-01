import { beforeEach, expect, it, vi } from 'vitest';
import type { NostrEvent } from 'nostr-tools';
import { setShown } from './known';
import { newsSince, takeNews } from './take';
import { addTold, getTold } from './told';

let store: Record<string, unknown>;
const area = () => ({
  get: async (k: string) => ({ [k]: store[k] }),
  set: async (v: Record<string, unknown>) => { Object.assign(store, v); },
});
vi.stubGlobal('chrome', { storage: { local: area(), session: area() } });
beforeEach(() => { store = {}; });

const now = () => Math.floor(Date.now() / 1000);
const event = (id: string, ago = 10) => ({ id, created_at: now() - ago, content: '' }) as NostrEvent;

it('tells once about what several relays give at the same time, oldest first', async () => {
  const told: string[][] = [];
  const tell = async (fresh: NostrEvent[]) => { told.push(fresh.map(e => e.id)); };
  const since = await newsSince('me');
  await Promise.all([
    takeNews('me', [event('b', 5), event('a', 9)], since, () => true, tell),
    takeNews('me', [event('a', 9), event('c', 1)], since, () => true, tell),
    takeNews('me', [event('b', 5)], since, () => true, tell),
  ]);
  await takeNews('me', [event('a', 9)], await newsSince('me'), () => true, tell);
  expect(told).toEqual([['a', 'b'], ['c']]);
});

it('leaves out what is old, dated in the future, on the screen already, or no news', async () => {
  const tell = vi.fn(async () => {});
  await setShown('me', ['seen']);
  const since = await newsSince('me');
  await takeNews('me', [event('old', 4000), event('future', -3600), event('seen'), event('junk')], since, e => e.id !== 'junk', tell);
  expect(tell).not.toHaveBeenCalled();
});

it('goes on after a look that failed', async () => {
  const tell = vi.fn(async () => {});
  const since = await newsSince('me');
  await expect(takeNews('me', [event('a')], since, () => true, async () => { throw new Error('no'); })).rejects.toThrow('no');
  await takeNews('me', [event('a')], since, () => true, tell);
  expect(tell).toHaveBeenCalledTimes(1);
});

it('keeps the last fifty that it told about, each once, and nothing huge', async () => {
  await addTold('me', Array.from({ length: 60 }, (_, i) => event(`e${i}`)));
  await addTold('me', [event('e59'), { ...event('big'), content: 'x'.repeat(30_000) }]);
  const ids = (await getTold('me')).map(e => e.id);
  expect([ids.length, ids[0], ids.at(-1)]).toEqual([50, 'e10', 'e59']);
});
