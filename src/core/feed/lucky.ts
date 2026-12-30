import type { NDKFilter } from '@nostr-dev-kit/ndk';
import { hasMedia, MEDIA_KINDS, warningOf } from '../events/media';
import { newestVersions } from './explore';
import { choosePeople, pickRandom, type Person } from './popular';
import { sortOf, type FeedRules, type Judged } from './rules';

// "I am lucky": something at random from people whom the user does not follow, but whom others close to them do.

export const WANTED = ['anything', 'posts', 'articles', 'people'] as const;
export type Wanted = (typeof WANTED)[number];

type Found = Judged & { id: string; created_at?: number };
export type Lucky<T> = { kind: 'post' | 'article'; event: T } | { kind: 'person'; person: Person };

const AUTHORS = 150; // asked at once, others each time
const PEOPLE = 15;
const YEAR = 365 * 24 * 3600;
const SHORTEST = 25; // a post with fewer letters rarely says something to a stranger
const POST_KINDS: number[] = [1, ...MEDIA_KINDS];

// The people of the network whom the user does not follow
export function strangers(network: string[], follows: string[], me: string, away: (pubkey: string) => boolean): string[] {
  const known = new Set([...follows, me]);
  return network.filter(pk => !known.has(pk) && !away(pk));
}

// What to ask the relays for. Posts come from any day of the last year, or else only the latest would ever be seen;
// anyDay is false when that brought nothing.
export function luckyFilters(people: string[], wanted: Wanted, now: number, anyDay: boolean, random: () => number = Math.random): NDKFilter[] {
  const until = anyDay ? { until: now - Math.floor(random() * YEAR) } : {};
  const out: NDKFilter[] = [];
  if (people.length === 0) return out;
  if (wanted === 'anything' || wanted === 'posts') out.push({ kinds: POST_KINDS, authors: pickRandom(people, AUTHORS, random), limit: 80, ...until });
  if (wanted === 'anything' || wanted === 'articles') out.push({ kinds: [30023], authors: pickRandom(people, wanted === 'articles' ? AUTHORS * 3 : AUTHORS, random), limit: 40 });
  if (wanted === 'anything' || wanted === 'people') out.push({ kinds: [0], authors: pickRandom(people, PEOPLE, random) });
  return out;
}

// What can be shown of the answers, in random order, at most one post and one article of the same person.
// Sensitive ones come up only for someone who chose to see them like any other.
export function luckyPicks<T extends Found>(
  events: T[], wanted: Wanted, rules: FeedRules, hides: (event: Judged) => boolean, spam: (event: T) => boolean,
  seen: ReadonlySet<string>, random: () => number = Math.random,
): Lucky<T>[] {
  const fits = (event: T) => !hides(event) && (rules.sensitive === 'show' || warningOf(event.tags, event.content) === null);
  const onePerAuthor = (list: T[]) => Array.from(new Map(pickRandom(list, list.length, random).map(ev => [ev.pubkey, ev])).values());
  const posts = onePerAuthor(events.filter(ev => {
    if (!POST_KINDS.includes(ev.kind ?? 1) || seen.has(ev.id) || sortOf(ev) === 'answers' || spam(ev) || !fits(ev)) return false;
    return hasMedia(ev) || (ev.content.match(/\p{L}/gu)?.length ?? 0) >= SHORTEST;
  }));
  const articles = onePerAuthor(newestVersions(events.filter(ev => ev.kind === 30023))
    .filter(ev => !seen.has(ev.id) && ev.tags.some(t => t[0] === 'title' && t[1]?.trim()) && ev.content.trim() !== '' && fits(ev)));
  const profiles = events.filter(ev => ev.kind === 0 && !seen.has(ev.pubkey) && fits(ev));
  const people = choosePeople(profiles, profiles.map(ev => ev.pubkey), profiles.length)
    .filter(p => p.about !== '')
    .filter((p, i, all) => all.findIndex(o => o.pubkey === p.pubkey) === i);
  const some = wanted === 'anything' ? [4, 2, 2] : [8, 8, 8];
  const picks: Lucky<T>[] = [
    ...posts.slice(0, some[0]).map(event => ({ kind: 'post' as const, event })),
    ...articles.slice(0, some[1]).map(event => ({ kind: 'article' as const, event })),
    ...pickRandom(people, some[2], random).map(person => ({ kind: 'person' as const, person })),
  ];
  return pickRandom(picks, picks.length, random);
}

export const keyOf = (pick: Lucky<{ id: string }>) => (pick.kind === 'person' ? pick.person.pubkey : pick.event.id);
