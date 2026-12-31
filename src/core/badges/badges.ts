import { MAKER, OFFICIAL } from '../feed/maker';

// The badges of Nostru's users (NIP-58). The account that makes Nostru gives them by hand; the key signs, so nobody can
// give one to themselves. Other apps can show them too.
export const DEFINITION_KIND = 30009;
export const AWARD_KIND = 8;
export const WORN_KIND = 10008;

export interface Badge {
  id: string;
  name: string;
  about: string;
  numbers?: [first: number, last: number]; // each person gets one of these
  only?: string; // the one key that can have it
}

// The first one that somebody has stands beside their name, so the rarest come first
export const BADGES: readonly Badge[] = [
  { id: 'official', name: 'Official', about: 'The account of Nostru itself.', only: OFFICIAL },
  { id: 'inner-circle', name: 'Inner Circle', about: 'Helps to make Nostru better. Given by invitation only.' },
  { id: 'genesis', name: 'Genesis', about: 'One of the first 21 people with a name at nostru.net.', numbers: [1, 21] },
  { id: 'the-100', name: 'The 100', about: 'One of the first 100 people with a name at nostru.net.', numbers: [22, 100] },
  { id: 'last-block-2026', name: 'Last Block 2026', about: 'Tried Nostru before 2026 was over. It will not be given out again.' },
  { id: 'bug-hunter', name: 'Bug Hunter', about: 'Found a bug in Nostru that was then repaired.' },
];

// The last names that count for Last Block 2026: when it is 2027 everywhere
export const LAST_BLOCK_ENDS = Date.UTC(2027, 0, 1, 12);

export const badgeById = (id: string) => BADGES.find(badge => badge.id === id);
export const addressOfBadge = (id: string) => `${DEFINITION_KIND}:${MAKER}:${id}`;
export const pictureOf = (id: string) => `/badges/${id}.webp`;
const PUBLIC_PICTURES = 'https://raw.githubusercontent.com/i2dor/nostru/main/public/badges';

interface Signed { id: string; kind?: number; pubkey: string; created_at?: number; tags: string[][] }
export interface Award { id: string; badge: string; at: number; people: string[]; first?: number }
export interface WornList { at: number; awards: string[] }
export interface BadgeState { awards: Award[]; lists: Record<string, WornList> }
export interface Held { badge: Badge; award: string; number?: number; at: number; worn: boolean; listed: boolean }

export const NO_BADGES: BadgeState = { awards: [], lists: {} };

const HEX = /^[0-9a-f]{64}$/;
const MAX_PEOPLE = 1000;

export function readAward(event: Signed): Award | null {
  if (event.kind !== AWARD_KIND || event.pubkey !== MAKER) return null;
  const address = event.tags.find(tag => tag[0] === 'a')?.[1] ?? '';
  const badge = BADGES.find(({ id }) => addressOfBadge(id) === address);
  if (!badge) return null;
  const people = Array.from(new Set(event.tags.filter(tag => tag[0] === 'p' && HEX.test(tag[1] ?? '')).map(tag => tag[1]))).slice(0, MAX_PEOPLE);
  const first = Number(event.tags.find(tag => tag[0] === 'first')?.[1]);
  return { id: event.id, badge: badge.id, at: event.created_at ?? 0, people, ...(badge.numbers && Number.isInteger(first) ? { first } : {}) };
}

// The badges of the maker of Nostru that somebody chose to wear. Other badges in the list are none of our business.
export function readWornList(event: Signed): WornList {
  const ours = new Set(BADGES.map(({ id }) => addressOfBadge(id)));
  const awards = event.tags.flatMap((tag, i) => (tag[0] === 'e' && event.tags[i - 1]?.[0] === 'a' && ours.has(event.tags[i - 1][1]) ? [tag[1]] : []));
  return { at: event.created_at ?? 0, awards };
}

// What the relays answered on top of what was known. One relay may have less than another, so nothing is dropped
// because it is missing; only what the maker deleted goes.
export function withAnswers(old: BadgeState, events: Signed[]): BadgeState {
  const awards = new Map(old.awards.map(award => [award.id, award]));
  const lists = { ...old.lists };
  const gone = new Set<string>();
  for (const event of events) {
    if (event.kind === 5 && event.pubkey === MAKER) event.tags.forEach(tag => { if (tag[0] === 'e') gone.add(tag[1]); });
    const award = readAward(event);
    if (award) awards.set(award.id, award);
    if (event.kind === WORN_KIND && (event.created_at ?? 0) >= (lists[event.pubkey]?.at ?? 0)) lists[event.pubkey] = readWornList(event);
  }
  return { awards: Array.from(awards.values()).filter(({ id }) => !gone.has(id)).sort((a, b) => a.at - b.at || (a.id < b.id ? -1 : 1)), lists };
}

// Two states of knowledge in one, the newer list of each person
export function merged(one: BadgeState, other: BadgeState): BadgeState {
  const awards = new Map([...one.awards, ...other.awards].map(award => [award.id, award]));
  const lists = { ...one.lists };
  for (const [pubkey, list] of Object.entries(other.lists)) if (list.at > (lists[pubkey]?.at ?? -1)) lists[pubkey] = list;
  return withAnswers({ awards: Array.from(awards.values()), lists }, []);
}

// The badges of one person, the rarest first. A badge is worn from the day it is given, until its owner publishes a
// list of badges without it.
export function badgesOf({ awards, lists }: BadgeState, pubkey: string): Held[] {
  const list = lists[pubkey];
  return BADGES.flatMap(badge => {
    if (badge.only && badge.only !== pubkey) return [];
    for (const award of awards) { // the oldest first: the same badge twice counts once
      const place = award.badge === badge.id ? award.people.indexOf(pubkey) : -1;
      if (place < 0) continue;
      const number = badge.numbers && award.first !== undefined ? award.first + place : undefined;
      if (badge.numbers && (number === undefined || number < badge.numbers[0] || number > badge.numbers[1])) continue;
      const listed = !!list?.awards.includes(award.id);
      return [{ badge, award: award.id, number, at: award.at, listed, worn: listed || !list || list.at <= award.at }];
    }
    return [];
  });
}

export const titleOf = ({ badge, number }: Pick<Held, 'badge' | 'number'>) => (number === undefined ? badge.name : `${badge.name} #${number}`);

export function nextNumber(state: BadgeState, badge: Badge): number | null {
  if (!badge.numbers) return null;
  const [first, last] = badge.numbers;
  const given = state.awards.filter(award => award.badge === badge.id && award.first !== undefined).map(award => award.first! + award.people.length);
  const next = Math.max(first, ...given);
  return next <= last ? next : null;
}

// --- what goes to the relays ---

export function definitionOf(badge: Badge): { kind: number; content: string; tags: string[][] } {
  const picture = `${PUBLIC_PICTURES}/${badge.id}.webp`;
  return { kind: DEFINITION_KIND, content: '', tags: [['d', badge.id], ['name', badge.name], ['description', badge.about], ['image', picture, '384x384'], ['thumb', picture, '384x384']] };
}

export function awardOf(badge: Badge, people: string[], first: number | null): { kind: number; content: string; tags: string[][] } {
  if (badge.only && people.some(pubkey => pubkey !== badge.only)) throw new Error(`${badge.name} is only for the account of Nostru.`);
  if (badge.numbers) {
    if (first === null || first < badge.numbers[0] || first + people.length - 1 > badge.numbers[1]) throw new Error(`${badge.name} has numbers from ${badge.numbers[0]} to ${badge.numbers[1]}.`);
  }
  return { kind: AWARD_KIND, content: '', tags: [['a', addressOfBadge(badge.id)], ...(badge.numbers ? [['first', String(first)]] : []), ...people.map(pubkey => ['p', pubkey])] };
}

// The list of worn badges with ours in place of what it had of ours; badges of others stay where they are
export function wornTags(tags: string[][], ours: Pick<Held, 'badge' | 'award'>[]): string[][] {
  const known = new Set(BADGES.map(({ id }) => addressOfBadge(id)));
  const others = tags.filter((tag, i) => !(tag[0] === 'a' && known.has(tag[1])) && !(tag[0] === 'e' && tags[i - 1]?.[0] === 'a' && known.has(tags[i - 1][1])));
  return [...others, ...ours.flatMap(({ badge, award }) => [['a', addressOfBadge(badge.id)], ['e', award]])];
}

// Names as they come from a list: one to a line or with commas, "7. mara  2026-12-31T20:10Z  in Nostru" included
export function namesIn(text: string): string[] {
  const words = text.split(/\n/).flatMap(line => {
    const numbered = line.match(/^\s*\d+\.\s+(\S+)/);
    return numbered ? [numbered[1]] : line.split(/[\s,;]+/);
  });
  return Array.from(new Set(words.map(word => word.trim()).filter(Boolean)));
}
