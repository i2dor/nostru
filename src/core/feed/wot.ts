import type { NDKFilter } from '@nostr-dev-kit/ndk';
import { MEDIA_KINDS, VOICE_KIND } from '../events/media';
import { POLL_KIND } from '../events/poll';

export const WOT_MAX = 2000;
const THIRD_CIRCLE_SOURCES = 200;
const THIRD_CIRCLE_MIN = 2; // one stranger's follow is not enough
const AUTHORS_PER_FILTER = 250;

// Follow lists in the wild hold empty, npub and uppercase values. NDK throws on them.
export function cleanPubkeys(list: readonly string[]): string[] {
  const out = new Set<string>();
  for (const pk of list) {
    if (typeof pk === 'string' && /^[0-9a-f]{64}$/i.test(pk)) out.add(pk.toLowerCase());
  }
  return Array.from(out);
}

export function collectFollowLists(
  events: { pubkey: string; created_at?: number; tags: string[][] }[],
): Map<string, string[]> {
  const newest = new Map<string, (typeof events)[number]>();
  for (const ev of events) {
    const old = newest.get(ev.pubkey);
    if (!old || (ev.created_at ?? 0) > (old.created_at ?? 0)) newest.set(ev.pubkey, ev);
  }
  return new Map(Array.from(newest, ([pk, ev]) =>
    [pk, cleanPubkeys(ev.tags.filter(t => t[0] === 'p').map(t => t[1]))] as [string, string[]]));
}

function countFollowers(lists: Map<string, string[]>, owners: Set<string>): Map<string, number> {
  const score = new Map<string, number>();
  for (const [owner, list] of lists) {
    if (!owners.has(owner)) continue;
    for (const pk of cleanPubkeys(list)) score.set(pk, (score.get(pk) ?? 0) + 1);
  }
  return score;
}

const byScore = (score: Map<string, number>) => (a: string, b: string) => (score.get(b) ?? 0) - (score.get(a) ?? 0);

// Me, then the people I follow, then the people they follow, then one circle further.
// Inside each circle, by how many people of the circle before follow them.
export function computeWot(
  me: string, myFollows: string[], lists: Map<string, string[]>,
  muted: Set<string>, blocked: Set<string>, furtherLists: Map<string, string[]> = new Map(),
): string[] {
  const mine = new Set(cleanPubkeys(myFollows));
  mine.delete(me);
  const score = countFollowers(lists, mine);
  const direct = Array.from(mine).sort(byScore(score));
  const second = Array.from(score.keys()).filter(pk => pk !== me && !mine.has(pk)).sort(byScore(score));
  const known = new Set([me, ...direct, ...second]);
  const further = countFollowers(furtherLists, new Set(second));
  const third = Array.from(further.keys())
    .filter(pk => !known.has(pk) && (further.get(pk) ?? 0) >= THIRD_CIRCLE_MIN)
    .sort(byScore(further));
  return [me, ...direct, ...second, ...third].filter(pk => !muted.has(pk) && !blocked.has(pk)).slice(0, WOT_MAX);
}

// Whose lists to ask for to reach the third circle. Nobody, when the first two already fill the network.
export function thirdCircleSources(me: string, myFollows: string[], entries: string[]): string[] {
  if (entries.length >= WOT_MAX) return [];
  const near = new Set([me, ...cleanPubkeys(myFollows)]);
  return entries.filter(pk => !near.has(pk)).slice(0, THIRD_CIRCLE_SOURCES);
}

export function isWotDefinitive(received: number, asked: number): boolean {
  return received > 0 && received >= asked / 2;
}

export type GlobalMode = 'loading' | 'retry' | 'no-follows' | 'building' | 'wot' | 'all';

export function globalMode(s: {
  enabled: boolean; showAll: boolean; follows: string[] | null;
  uncertain: boolean; building: boolean; entries: string[];
}): GlobalMode {
  if (!s.enabled || s.showAll) return 'all';
  if (s.uncertain) return 'retry';
  if (s.follows === null) return 'loading';
  if (s.follows.length === 0) return 'no-follows';
  if (s.entries.length === 0) return 'loading';
  return s.building ? 'building' : 'wot';
}

// Posts, polls, reposts, articles, pictures and videos. Only from people in the network: strangers' pictures are not asked for.
export const NETWORK_KINDS: number[] = [1, 6, 16, POLL_KIND, VOICE_KIND, 9802, 30023, ...MEDIA_KINDS];

// kinds: for a feed that shows only some of them
export function buildGlobalFilters(entries: string[], kinds?: number[]): NDKFilter[] {
  if (entries.length === 0) return [{ kinds: kinds ?? [1], limit: 50 }];
  const authors = entries.slice(0, WOT_MAX);
  const out: NDKFilter[] = [];
  for (let i = 0; i < authors.length; i += AUTHORS_PER_FILTER) {
    out.push({ kinds: kinds ?? NETWORK_KINDS, authors: authors.slice(i, i + AUTHORS_PER_FILTER), limit: 50 });
  }
  return out;
}

// null = ask nothing yet. Unfiltered posts are asked for only in 'all'.
// popular: the accounts shown to someone who follows nobody, null while they load
export function globalFilters(mode: GlobalMode, entries: string[], popular: string[] | null, kinds?: number[]): NDKFilter[] | null {
  if (mode === 'loading' || mode === 'retry') return null;
  if (mode === 'no-follows') return popular && buildGlobalFilters(popular, kinds);
  return buildGlobalFilters(mode === 'wot' || mode === 'building' ? entries : [], kinds);
}
