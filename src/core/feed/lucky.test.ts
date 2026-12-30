import { describe, it, expect } from 'vitest';
import { keyOf, luckyFilters, luckyPicks, strangers } from './lucky';
import { NO_RULES } from './rules';

const pk = (n: number) => n.toString(16).padStart(64, '0');
const LONG = 'Something that is long enough to say a thing';
let count = 0;
const event = (author: number, kind: number, content: string, tags: string[][] = []) => ({ id: pk(1000 + ++count), pubkey: pk(author), kind, content, tags, created_at: count });
const none = () => false;
const picks = (events: ReturnType<typeof event>[], more: Partial<{ wanted: 'anything' | 'posts'; rules: typeof NO_RULES; hides: () => boolean; spam: () => boolean; seen: Set<string> }> = {}) =>
  luckyPicks(events, more.wanted ?? 'anything', more.rules ?? NO_RULES, more.hides ?? none, more.spam ?? none, more.seen ?? new Set());

describe('strangers', () => {
  it('leaves out me, those I follow and those I muted', () => {
    expect(strangers([1, 2, 3, 4].map(pk), [pk(2)], pk(1), p => p === pk(4))).toEqual([pk(3)]);
  });
});

describe('luckyFilters', () => {
  const people = Array.from({ length: 2000 }, (_, i) => pk(i));
  it('asks only named people, never everyone', () => {
    expect(luckyFilters([], 'anything', 1e9, true)).toEqual([]);
    for (const filter of luckyFilters(people, 'anything', 1e9, true)) expect(filter.authors!.length).toBeGreaterThan(0);
  });
  it('asks only for what is wanted', () => {
    expect(luckyFilters(people, 'anything', 1e9, true).map(f => f.kinds![0])).toEqual([1, 30023, 0]);
    expect(luckyFilters(people, 'people', 1e9, true).map(f => f.kinds)).toEqual([[0]]);
  });
  it('takes a day of the last year, or none', () => {
    expect(luckyFilters(people, 'posts', 1e9, true, () => 0.5)[0].until).toBe(1e9 - 365 * 12 * 3600);
    expect(luckyFilters(people, 'posts', 1e9, false)[0].until).toBeUndefined();
  });
});

describe('luckyPicks', () => {
  it('brings posts, articles and people', () => {
    const found = picks([
      event(1, 1, LONG), event(2, 30023, 'text', [['d', 'a'], ['title', 'T']]), event(3, 0, JSON.stringify({ name: 'Ana', about: 'I write' })),
    ]);
    expect(found.map(p => p.kind).sort()).toEqual(['article', 'person', 'post']);
  });

  it('leaves out answers, short words, spam and what was already shown', () => {
    const seen = event(1, 1, LONG);
    expect(picks([
      event(1, 1, 'gm'), event(2, 1, LONG, [['e', pk(9), '', 'reply']]), seen,
      event(3, 0, JSON.stringify({ name: 'No words' })), event(4, 0, 'broken'), event(5, 30023, 'text', [['d', 'x']]),
    ], { seen: new Set([seen.id]) })).toEqual([]);
    expect(picks([event(1, 1, LONG)], { spam: () => true })).toEqual([]);
    expect(picks([event(1, 1, LONG)], { hides: () => true })).toEqual([]);
  });

  it('brings a sensitive post only to someone who sees them like any other', () => {
    const marked = [event(1, 1, LONG, [['content-warning', '']])];
    expect(picks(marked)).toEqual([]);
    expect(picks(marked, { rules: { ...NO_RULES, sensitive: 'show' } })).toHaveLength(1);
  });

  it('brings one post of a person, and a person once', () => {
    const profile = JSON.stringify({ name: 'Ana', about: 'I write' });
    expect(picks([event(1, 1, LONG), event(1, 1, LONG), event(3, 0, profile), event(3, 0, profile)])).toHaveLength(2);
  });

  it('names each one by its post or its person', () => {
    const post = event(1, 1, LONG);
    expect(keyOf(picks([post])[0])).toBe(post.id);
    expect(keyOf(picks([event(3, 0, JSON.stringify({ name: 'Ana', about: 'I write' }))])[0])).toBe(pk(3));
  });
});
