import { useEffect, useMemo, useState } from 'react';
import type { NDKFilter } from '@nostr-dev-kit/ndk';
import { askFollowers, countAt, followerFilters } from '../../core/feed/followers';
import { useConfiguredRelays } from './hooks';

const FACES = 5;
const KEPT_MS = 5 * 60_000;

type Answers = Map<string, (number | null)[]>; // by relay, a count for each filter
interface Counts { answers: Answers; done: boolean }

export interface FollowerCount {
  total: number | null;  // null: not known yet, or no relay counts
  known: number;         // those that the user follows
  faces: string[];       // some of them
  relays: string[];      // where to get the lists, the one with the most first
  done: boolean;
}

const NOTHING: Counts = { answers: new Map(), done: false };
const lately = new Map<string, { at: number; counts: Counts }>(); // for the way back to a profile

const sum = (counts: (number | null)[]) => counts.reduce<number>((all, n) => all + (n ?? 0), 0);
const most = (answers: Answers, urls: string[]) => [...urls].sort((a, b) => sum(answers.get(b) ?? []) - sum(answers.get(a) ?? []));

function useCounts(name: string, urls: string[] | null, filters: NDKFilter[]): Counts {
  const key = JSON.stringify([name, urls, filters.map(f => f.authors?.length)]);
  const [state, setState] = useState<{ key: string; counts: Counts } | null>(null);
  useEffect(() => {
    if (!urls?.length || !filters.length) return;
    const before = lately.get(key);
    if (before && Date.now() - before.at < KEPT_MS) { setState({ key, counts: before.counts }); return; }
    const answers: Answers = new Map();
    const stops = urls.map(url => countAt(url, filters, counts => {
      answers.set(url, counts);
      const now = { answers: new Map(answers), done: answers.size === urls.length };
      if (now.done && [...answers.values()].some(all => all.some(n => n !== null))) lately.set(key, { at: Date.now(), counts: now });
      setState({ key, counts: now });
    }));
    return () => { for (const stop of stops) stop(); };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  return state?.key === key ? state.counts : NOTHING;
}

// How many follow this person, by the relay that knows the most of them. `mine` are the people that the user follows,
// null while that is not known.
export function useFollowers(pubkey: string, me: string, mine: string[] | null): FollowerCount {
  const relayList = useConfiguredRelays();
  const urls = useMemo(() => relayList && [...new Set(relayList)], [relayList]);
  const everyone = useMemo(() => followerFilters(pubkey), [pubkey]);
  const near = useMemo(() => followerFilters(pubkey, mine?.filter(p => p !== pubkey && p !== me) ?? []), [pubkey, me, mine]);
  const all = useCounts(pubkey, urls, everyone);
  const known = useCounts(`${pubkey} near ${me}`, urls, near);
  const [faces, setFaces] = useState<string[]>([]);

  useEffect(() => {
    setFaces([]);
    if (!known.done) return;
    const [best] = most(known.answers, [...known.answers.keys()]);
    const filter = near[known.answers.get(best)?.findIndex(n => !!n) ?? -1];
    if (!filter) return;
    const found = new Set<string>();
    return askFollowers(best, { ...filter, limit: FACES }, f => { found.add(f.pubkey); }, () => setFaces([...found].slice(0, FACES)));
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [known]);

  return useMemo(() => {
    const totals = [...all.answers.values()].flatMap(([n]) => n ?? []);
    return {
      total: totals.length ? Math.max(...totals) : null,
      known: Math.max(0, ...[...known.answers.values()].map(sum)),
      faces,
      relays: most(all.answers, urls ?? []),
      done: all.done,
    };
  }, [all, known, faces, urls]);
}
