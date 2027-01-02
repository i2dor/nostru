import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type NDK from '@nostr-dev-kit/ndk';
import type { NDKEvent } from '@nostr-dev-kit/ndk';
import { Reactions, reactionsTo } from './reactions';

interface Sub { filter: { kinds: number[]; '#e': string[]; since?: number }; answers: Sub['filter']; comments: { kinds: number[]; '#E'?: string[] }; stopped: boolean; send: (event: unknown) => void }

function start() {
  const subs: Sub[] = [];
  const ndk = {
    subscribe: ([filter, answers, comments]: Sub['filter'][]) => {
      let hear: (event: unknown) => void = () => {};
      const sub: Sub = { filter, answers, comments, stopped: false, send: event => hear(event) };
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

  it('reaches an article by its address too, in whichever version', () => {
    const asked: Record<string, unknown>[][] = [];
    let hear: (event: unknown) => void = () => {};
    const ndk = { subscribe: (filters: Record<string, unknown>[]) => { asked.push(filters); return { on: (_: string, tell: typeof hear) => { hear = tell; }, stop: () => {} }; } } as unknown as NDK;
    const reactions = new Reactions(ndk, 'me');
    reactions.watch('new', () => {}, '30023:ana:bread');
    reactions.watch('note', () => {});
    vi.advanceTimersByTime(200);
    expect(asked[0].filter(f => '#a' in f || '#A' in f).map(f => f['#a'] ?? f['#A'])).toEqual([['30023:ana:bread'], ['30023:ana:bread'], ['30023:ana:bread']]);
    hear({ id: '1', kind: 7, tags: [['e', 'old'], ['a', '30023:ana:bread']] });
    hear({ id: '2', kind: 1111, tags: [['A', '30023:ana:bread'], ['a', '30023:ana:bread']] });
    hear({ id: '3', kind: 1, tags: [['a', '30023:ana:bread', '', 'mention']] });
    hear({ id: '4', kind: 7, tags: [['a', '30023:ana:other']] });
    vi.advanceTimersByTime(100);
    expect(reactions.of('new').map(e => e.id)).toEqual(['1']);
    expect(reactions.answersTo('new').map(e => e.id)).toEqual(['2']);
    expect(reactions.of('note')).toEqual([]);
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

  const id = (c: string) => c.repeat(64);
  const note = (own: string, by: string, tags: string[][], kind = 1, content = '') => ({ id: id(own), pubkey: by, kind, tags, content }) as unknown as NDKEvent;

  it('counts the answers, also those to answers, and no quotes', () => {
    const { subs, reactions } = start();
    const tell = vi.fn();
    reactions.watch(id('a'), tell);
    vi.advanceTimersByTime(200);
    expect(subs[0].answers).toEqual({ kinds: [1, 1111, 1244], '#e': [id('a')] });
    expect(subs[0].comments).toEqual({ kinds: [1111, 1244], '#E': [id('a')] });
    const first = note('1', 'x', [['e', id('a'), '', 'root']]);
    subs[0].send(first);
    subs[0].send(note('2', 'y', [['e', id('a'), '', 'root'], ['e', id('1'), '', 'reply']]));
    subs[0].send(note('3', 'z', [['q', id('a')], ['e', id('a')]]));
    subs[0].send(note('4', 'z', [['e', id('a'), '', 'mention']]));
    subs[0].send(note('5', 'z', [['E', id('a')], ['K', '20'], ['e', id('1')], ['k', '1111']], 1111));
    subs[0].send(first);
    vi.advanceTimersByTime(100);
    expect(reactions.answersTo(id('a')).map(e => e.id)).toEqual([id('1'), id('2'), id('5')]);
    expect(reactions.of(id('a'))).toEqual([]);
    expect(tell).toHaveBeenCalledTimes(1);
  });

  it('counts for a post in the middle what was said further down, and forgets what its author deleted', () => {
    const { subs, reactions } = start();
    const middle = vi.fn();
    reactions.watch(id('a'), () => {});
    reactions.watch(id('1'), middle);
    reactions.watch(id('2'), () => {});
    vi.advanceTimersByTime(200);
    const say = (one: unknown) => { subs[0].send(one); vi.advanceTimersByTime(100); };
    say(note('1', 'x', [['e', id('a'), '', 'root']]));
    say(note('2', 'y', [['e', id('a'), '', 'root'], ['e', id('1'), '', 'reply']]));
    middle.mockClear();
    say(note('3', 'x', [['e', id('a'), '', 'root'], ['e', id('2'), '', 'reply']]));
    expect(middle).toHaveBeenCalled();
    expect([id('a'), id('1'), id('2')].map(one => reactions.answersTo(one).length)).toEqual([3, 2, 1]);
    const before = reactions.answersTo(id('a'));
    say(like('6', id('a')));
    expect(reactions.answersTo(id('a'))).toBe(before);
    say(note('7', 'w', [['e', id('2')]], 5));
    expect(reactions.answersTo(id('a'))).toHaveLength(3);
    middle.mockClear();
    say(note('8', 'y', [['e', id('2')]], 5));
    expect(middle).toHaveBeenCalled();
    expect(reactions.answersTo(id('1')).map(e => e.id)).toEqual([]); // what stood under it stands alone now
    expect(reactions.answersTo(id('a')).map(e => e.id)).toEqual([id('1'), id('3')]);
  });

  it('asks by name for what the user did, and starts again for another account', () => {
    const asked: object[][] = [];
    const ndk = { subscribe: (filters: object[]) => { asked.push(filters); return { on: () => {}, stop: () => {} }; } } as unknown as NDK;
    const mine = reactionsTo(ndk, 'me');
    mine.watch('a', () => {});
    vi.advanceTimersByTime(200);
    expect(asked[0].slice(3)).toEqual([{ kinds: [6, 7, 16, 1, 1111, 1244], authors: ['me'], '#e': ['a'] }, { kinds: [9735], '#P': ['me'], '#e': ['a'] }]);
    expect(reactionsTo(ndk, 'me')).toBe(mine);
    expect(reactionsTo(ndk, 'other')).not.toBe(mine);
  });
});
