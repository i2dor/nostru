import { describe, expect, it, vi } from 'vitest';
import { History, type Page } from './history';

type Post = { id: string; created_at: number };
const post = (at: number): Post => ({ id: `p${at}`, created_at: at });
const posts = (from: number, to: number) => Array.from({ length: from - to + 1 }, (_, i) => post(from - i));

// A relay that sends at most `size` posts at a time, the newest first
const relay = (all: Post[], size: number) => (until = Infinity): Page<Post> => ({
  events: all.filter(p => p.created_at <= until).sort((a, b) => b.created_at - a.created_at).slice(0, size),
  answered: true,
});
const silent = (): Page<Post> => ({ events: [], answered: false });

function start(relays: Record<string, (until?: number) => Page<Post>>) {
  const ask = vi.fn((url: string, until?: number) => Promise.resolve(relays[url](until)));
  const history = new History<Post>(ask);
  history.add(Object.keys(relays));
  return { history, ask };
}
const at = (history: History<Post>) => history.list().map(p => p.created_at);
const nothing = () => {};

describe('History', () => {
  it('goes back page by page until the first post', async () => {
    const { history } = start({ a: relay(posts(25, 1), 10) });
    await history.older(nothing);
    expect(at(history)).toHaveLength(10);
    while (!history.over) await history.older(nothing);
    expect(at(history)).toEqual(posts(25, 1).map(p => p.created_at));
  });

  it('leaves no gap when one relay goes further back than another', async () => {
    const sparse = relay([post(1000), post(500), post(3)], 10);
    const { history } = start({ a: relay(posts(1000, 901), 10), b: sparse });
    await history.older(nothing);
    expect(history.since).toBe(991);
    expect(at(history)).toEqual(posts(1000, 991).map(p => p.created_at)); // 500 and 3 wait for relay a
    while (!history.over) await history.older(nothing);
    expect(at(history)).toEqual([...posts(1000, 901).map(p => p.created_at), 500, 3]);
  });

  it('gives up on a relay that stays silent, and does not let it hide posts', async () => {
    const { history, ask } = start({ a: relay(posts(3, 1), 10), b: silent });
    await history.older(nothing);
    expect(at(history)).toEqual([3, 2, 1]);
    expect(history.over).toBe(false);
    await history.older(nothing);
    expect(history.over).toBe(true);
    await history.older(nothing);
    expect(ask.mock.calls.filter(([url]) => url === 'b')).toHaveLength(2);
  });

  it('stops at a relay that sends the same posts whatever is asked', async () => {
    const { history } = start({ a: () => ({ events: posts(9, 5), answered: true }) });
    await history.older(nothing);
    await history.older(nothing);
    expect(history.over).toBe(true);
    expect(at(history)).toHaveLength(5);
  });

  it('takes a relay that becomes known later, once', async () => {
    const { history, ask } = start({ 'wss://a.test': relay([post(5)], 10), 'wss://b.test': relay([post(4)], 10) });
    history.add(['wss://A.test/']);
    await history.older(nothing);
    expect(ask).toHaveBeenCalledTimes(2);
    await history.older(nothing);
    expect(at(history)).toEqual([5, 4]);
  });
});
