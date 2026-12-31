import { describe, expect, it } from 'vitest';
import { existsSync } from 'node:fs';
import { MAKER, OFFICIAL } from '../feed/maker';
import { AWARD_KIND, BADGES, NO_BADGES, WORN_KIND, addressOfBadge, awardOf, badgeById, badgesOf, definitionOf, namesIn, nextNumber, readAward, titleOf, withAnswers, wornTags, type BadgeState } from './badges';

const key = (n: number) => n.toString(16).padStart(64, '0');
const [ana, dan, eva] = [key(1), key(2), key(3)];
const give = (id: string, badge: string, people: string[], at = 100, first?: number, pubkey = MAKER) => ({
  id, kind: AWARD_KIND, pubkey, created_at: at,
  tags: [['a', addressOfBadge(badge)], ...(first === undefined ? [] : [['first', String(first)]]), ...people.map(p => ['p', p])],
});
const wear = (pubkey: string, at: number, ...awards: [string, string][]) => ({
  id: `w${at}`, kind: WORN_KIND, pubkey, created_at: at, tags: awards.flatMap(([badge, id]) => [['a', addressOfBadge(badge)], ['e', id]]),
});
const titles = (state: BadgeState, pubkey: string) => badgesOf(state, pubkey).filter(held => held.worn).map(titleOf);

describe('who has which badge', () => {
  it('reads an award with numbers in the order of the people', () => {
    const state = withAnswers(NO_BADGES, [give('x', 'genesis', [ana, dan], 100, 7)]);
    expect(titles(state, ana)).toEqual(['Genesis #7']);
    expect(titles(state, dan)).toEqual(['Genesis #8']);
    expect(titles(state, eva)).toEqual([]);
  });

  it('believes only the key of the maker', () => {
    expect(readAward(give('x', 'inner-circle', [ana], 100, undefined, eva))).toBeNull();
    expect(readAward({ ...give('x', 'inner-circle', [ana]), tags: [['a', `30009:${eva}:inner-circle`], ['p', ana]] })).toBeNull();
    const state = withAnswers(NO_BADGES, [give('x', 'bug-hunter', [ana]), { id: 'd', kind: 5, pubkey: ana, created_at: 200, tags: [['e', 'x']] }]);
    expect(titles(state, ana)).toEqual(['Bug Hunter']);
  });

  it('puts the rarest first, and counts the same badge once, with its first number', () => {
    const state = withAnswers(NO_BADGES, [give('c', 'genesis', [ana], 300, 9), give('b', 'last-block-2026', [ana]), give('a', 'genesis', [ana], 100, 2), give('d', 'inner-circle', [ana])]);
    expect(titles(state, ana)).toEqual(['Inner Circle', 'Genesis #2', 'Last Block 2026']);
  });

  it('keeps the badge of the Nostru account for that account alone', () => {
    const state = withAnswers(NO_BADGES, [give('x', 'official', [ana, OFFICIAL])]);
    expect(titles(state, OFFICIAL)).toEqual(['Official']);
    expect(titles(state, ana)).toEqual([]);
    expect(() => awardOf(badgeById('official')!, [ana], null)).toThrow('only for the account of Nostru');
    expect(awardOf(badgeById('official')!, [OFFICIAL], null).tags).toContainEqual(['p', OFFICIAL]);
  });

  it('gives no number outside the range of the badge', () => {
    const state = withAnswers(NO_BADGES, [give('x', 'genesis', [ana, dan], 100, 21), give('y', 'the-100', [eva], 100)]);
    expect(titles(state, ana)).toEqual(['Genesis #21']);
    expect(titles(state, dan)).toEqual([]);
    expect(titles(state, eva)).toEqual([]);
  });

  it('keeps what it knew when a relay has less, and drops what the maker deleted', () => {
    const state = withAnswers(NO_BADGES, [give('x', 'bug-hunter', [ana]), give('y', 'inner-circle', [ana])]);
    expect(titles(withAnswers(state, []), ana)).toHaveLength(2);
    expect(titles(withAnswers(state, [{ id: 'd', kind: 5, pubkey: MAKER, created_at: 200, tags: [['e', 'y']] }]), ana)).toEqual(['Bug Hunter']);
  });

  it('lets the owner take a badge off, and wears a new one from the first day', () => {
    const given = withAnswers(NO_BADGES, [give('x', 'bug-hunter', [ana], 100), give('y', 'last-block-2026', [ana], 100)]);
    const chosen = withAnswers(given, [wear(ana, 200, ['bug-hunter', 'x'])]);
    expect(titles(chosen, ana)).toEqual(['Bug Hunter']);
    expect(badgesOf(chosen, ana).map(({ worn, listed }) => [worn, listed])).toEqual([[false, false], [true, true]]);
    expect(titles(withAnswers(chosen, [give('z', 'inner-circle', [ana], 300)]), ana)).toEqual(['Inner Circle', 'Bug Hunter']);
    expect(titles(withAnswers(chosen, [wear(ana, 150)]), ana)).toEqual(['Bug Hunter']); // an older list changes nothing
  });
});

describe('what goes to the relays', () => {
  it('comes back as it was given', () => {
    const { kind, tags } = awardOf(badgeById('the-100')!, [ana, dan], 22);
    expect(readAward({ id: 'x', kind, tags, pubkey: MAKER, created_at: 5 })).toEqual({ id: 'x', badge: 'the-100', at: 5, people: [ana, dan], first: 22 });
  });

  it('never goes past the last number', () => {
    const genesis = badgeById('genesis')!;
    expect(() => awardOf(genesis, [ana, dan], 21)).toThrow('1 to 21');
    expect(() => awardOf(genesis, [ana], null)).toThrow('1 to 21');
    expect(nextNumber(NO_BADGES, genesis)).toBe(1);
    expect(nextNumber(withAnswers(NO_BADGES, [give('x', 'genesis', [ana, dan], 100, 1)]), genesis)).toBe(3);
    expect(nextNumber(withAnswers(NO_BADGES, [give('x', 'genesis', [ana], 100, 21)]), genesis)).toBeNull();
    expect(nextNumber(NO_BADGES, badgeById('bug-hunter')!)).toBeNull();
  });

  it('keeps the badges of others in the list', () => {
    const other = [['a', `30009:${eva}:bravery`], ['e', 'e1']];
    const old = [...other, ['a', addressOfBadge('genesis')], ['e', 'x'], ['t', 'kept']];
    const bug = badgeById('bug-hunter')!;
    expect(wornTags(old, [{ badge: bug, award: 'y' }])).toEqual([...other, ['t', 'kept'], ['a', addressOfBadge('bug-hunter')], ['e', 'y']]);
  });

  it('has a picture for every badge, in the package and for other apps', () => {
    for (const badge of BADGES) {
      expect(existsSync(`public/badges/${badge.id}.webp`)).toBe(true);
      expect(definitionOf(badge).tags.find(tag => tag[0] === 'image')?.[1]).toBe(`https://raw.githubusercontent.com/i2dor/nostru/main/public/badges/${badge.id}.webp`);
    }
  });
});

describe('namesIn', () => {
  it('reads a pasted list, with or without numbers', () => {
    expect(namesIn('  1. arthur  before\n  2. mara  2026-12-31T20:10Z  in Nostru\n')).toEqual(['arthur', 'mara']);
    expect(namesIn('ana, dan\nana@nostr.example ;npub1xyz ana')).toEqual(['ana', 'dan', 'ana@nostr.example', 'npub1xyz']);
    expect(namesIn(' \n')).toEqual([]);
  });
});
