import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type NDK from '@nostr-dev-kit/ndk';
import type { NDKEvent } from '@nostr-dev-kit/ndk';
import { Reactions } from './reactions';

interface Sub { filter: { '#e': string[]; since?: number }; stopped: boolean; send: (event: unknown) => void }

function start() {
  const subs: Sub[] = [];
  const ndk = {
    subscribe: (filter: Sub['filter']) => {
      let hear: (event: unknown) => void = () => {};
      const sub: Sub = { filter, stopped: false, send: event => hear(event) };
      subs.push(sub);
      return { on: (_: string, tell: typeof hear) => { hear = tell; }, stop: () => { sub.stopped = true; } };
    },
  } as unknown as NDK;
  return { subs, open: () => subs.filter(s => !s.stopped), reactions: new Reactions(ndk) };
}
const like = (id: string, ...posts: string[]) => ({ id, kind: 7, tags: posts.map(p => ['e', p]) }) as unknown as NDKEvent;

beforeEach(() => { vi.useFakeTimers(); });
afterEach(() => { vi.useRealTimers(); });

describe('what comes back to the posts on the screen', () => {
  it('is asked for together, and never leaves more than one question open', () => {
    const { subs, open, reactions } = start();
    for (let i = 0; i < 30; i++) reactions.watch(`p${i}`, () => {});
    vi.advanceTimersByTime(200);
    expect(subs.map(s => s.filter['#e'].length)).toEqual([20, 10]);
    vi.advanceTimersByTime(10_000);
    expect(open()).toHaveLength(1);
    expect(open()[0].filter['#e']).toHaveLength(30);
    expect(open()[0].filter.since).toBeTypeOf('number');
    reactions.watch('later', () => {});
    vi.advanceTimersByTime(10_000);
    expect(open()).toHaveLength(1);
    expect(open()[0].filter['#e']).toContain('later');
  });

  it('reaches each post that it names, once, and keeps the same list while nothing is new', () => {
    const { subs, reactions } = start();
    const a = vi.fn();
    const b = vi.fn();
    reactions.watch('a', a);
    reactions.watch('b', b);
    vi.advanceTimersByTime(200);
    subs[0].send(like('1', 'a', 'a', 'b'));
    subs[0].send(like('1', 'a', 'b'));
    subs[0].send(like('2', 'a', 'elsewhere'));
    vi.advanceTimersByTime(100);
    expect(a).toHaveBeenCalledTimes(1);
    expect(b).toHaveBeenCalledTimes(1);
    expect(reactions.of('a').map(e => e.id)).toEqual(['1', '2']);
    expect(reactions.of('b').map(e => e.id)).toEqual(['1']);
    const before = reactions.of('a');
    subs[0].send(like('2', 'a'));
    vi.advanceTimersByTime(100);
    expect(reactions.of('a')).toBe(before);
    expect(reactions.of('elsewhere')).toEqual([]);
  });

  it('is there at once when a post comes back, and is asked for again only after a minute', () => {
    const { subs, open, reactions } = start();
    const leave = reactions.watch('a', () => {});
    vi.advanceTimersByTime(3000);
    subs[0].send(like('1', 'a'));
    vi.advanceTimersByTime(10_000);
    leave();
    expect(open()).toHaveLength(0);
    const asked = () => subs.filter(s => s.filter.since === undefined).length;
    reactions.watch('a', () => {})();
    vi.advanceTimersByTime(3000);
    expect(reactions.of('a')).toHaveLength(1);
    expect(asked()).toBe(1);
    vi.advanceTimersByTime(60_000);
    reactions.watch('a', () => {});
    vi.advanceTimersByTime(3000);
    expect(asked()).toBe(2);
  });
});
