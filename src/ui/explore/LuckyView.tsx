import { useEffect, useMemo, useRef, useState } from 'react';
import type { NDKEvent } from '@nostr-dev-kit/ndk';
import { IconDice5 } from '@tabler/icons-react';
import { useNDK } from '../../core/ndk';
import { collect } from '../../core/events/collect';
import { MEDIA_KINDS } from '../../core/events/media';
import { keyOf, luckyFilters, luckyPicks, strangers, WANTED, type Lucky, type Wanted } from '../../core/feed/lucky';
import type { Person } from '../../core/feed/popular';
import { sortOf } from '../../core/feed/rules';
import { isSpam } from '../../core/feed/spamFilter';
import { FollowButton } from '../components/FollowButton';
import { useNav } from '../context/NavContext';
import { EmptyState, EventCard, Spinner } from '../feed/EventCard';
import { useBlocks, useCollect, useConfiguredRelays, useFollows, useMutes, usePopular, useProfile, useWot } from '../feed/hooks';
import { HidesContext, useFeedRules, useHides } from '../feed/rules';
import { useFollowing } from '../feed/useFollowing';
import { encodePubkey, truncateNpub } from '../../core/keys';
import { PostList } from '../components/parts';

const LABEL: Record<Wanted, string> = { anything: 'Anything', posts: 'Posts', articles: 'Articles', people: 'People' };
const ROUNDS = 4;
const WAIT_MS = 5000;
const ENOUGH = 3;
const PERSON_POSTS = 3;

type Found = Lucky<NDKEvent>;
interface Table { wanted: Wanted; shown: Found | null; next: Found[]; seen: Set<string> }

// What is on the table outlives the view, so that coming back from the post finds it still there
const tables = new Map<string, Table>();
const tableOf = (pubkey: string): Table => {
  if (!tables.has(pubkey)) tables.set(pubkey, { wanted: 'anything', shown: null, next: [], seen: new Set() });
  return tables.get(pubkey)!;
};

function LatestPosts({ pubkey }: { pubkey: string }) {
  const configured = useConfiguredRelays();
  const hides = useHides();
  const update = useCollect([{ kinds: [1, ...MEDIA_KINDS] as number[], authors: [pubkey], limit: 30 }], configured, 6000);
  const posts = (update?.events ?? [])
    .filter(ev => sortOf(ev) !== 'answers' && !hides(ev))
    .sort((a, b) => (b.created_at ?? 0) - (a.created_at ?? 0))
    .slice(0, PERSON_POSTS);
  if (posts.length === 0) return update?.done ? <EmptyState text="No recent posts on your relays." /> : <Spinner />;
  return <PostList>{posts.map(ev => <EventCard key={ev.id} event={ev} />)}</PostList>;
}

function PersonCard({ me, person }: { me: string; person: Person }) {
  const { push } = useNav();
  const following = useFollowing(me, person.pubkey);
  const [noPicture, setNoPicture] = useState(false);
  const open = () => push({ view: 'profile', pubkey: person.pubkey });
  return (
    <div>
      <div className="space-y-3 border-b border-zinc-100 dark:border-zinc-800 px-4 py-4">
        <div className="flex items-center gap-3">
          <button type="button" onClick={open} aria-label="View profile" className="flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-full bg-accent/10 text-accent">
            {person.picture && !noPicture
              ? <img src={person.picture} alt="" onError={() => setNoPicture(true)} className="h-full w-full object-cover" />
              : person.name.slice(0, 2).toUpperCase()}
          </button>
          <button type="button" onClick={open} className="min-w-0 flex-1 truncate text-left text-base font-medium hover:underline">{person.name}</button>
          <FollowButton following={following} />
        </div>
        <p className="line-clamp-6 whitespace-pre-wrap break-words text-sm leading-relaxed text-zinc-600 dark:text-zinc-300">{person.about}</p>
        {following.error && <p role="alert" className="text-xs text-red-500">{following.error}</p>}
      </div>
      <LatestPosts pubkey={person.pubkey} />
    </div>
  );
}

// Who wrote what came up, with the button to follow them
function Author({ me, pubkey }: { me: string; pubkey: string }) {
  const { push } = useNav();
  const profile = useProfile(pubkey);
  const following = useFollowing(me, pubkey);
  const name = profile?.displayName ?? profile?.name ?? truncateNpub(encodePubkey(pubkey));
  return (
    <div className="px-4 py-3">
      <div className="flex items-center gap-3">
        <button type="button" onClick={() => push({ view: 'profile', pubkey })} className="min-w-0 flex-1 truncate text-left text-xs text-zinc-500 hover:underline">
          More from {name}
        </button>
        <FollowButton following={following} />
      </div>
      {following.error && <p role="alert" className="mt-1 text-xs text-red-500">{following.error}</p>}
    </div>
  );
}

export function LuckyView({ pubkey }: { pubkey: string }) {
  const { ndk } = useNDK();
  const configured = useConfiguredRelays();
  const { list: follows, uncertain, retry } = useFollows(pubkey);
  // It keeps the network it opened with, or each new follow would have it built again
  const openedWith = useRef<string[] | null>(null);
  if (follows?.length && !openedWith.current) openedWith.current = follows;
  const { entries, building } = useWot(pubkey, openedWith.current, true);
  const popular = usePopular(follows?.length === 0 && !openedWith.current);
  const blocks = useBlocks();
  const mutes = useMutes();
  const rules = useFeedRules();
  const hides = useHides();

  const table = tableOf(pubkey);
  const [wanted, setWanted] = useState(table.wanted);
  const [shown, setShown] = useState(table.shown);
  const [state, setState] = useState<'ready' | 'looking' | 'nothing'>('ready');
  const stop = useRef(() => {});

  // null while the network is not known yet
  const people = useMemo(() => {
    const network = follows === null ? null : !openedWith.current ? popular : building ? null : entries;
    return network && strangers(network, follows ?? [], pubkey, pk => blocks.has(pk) || mutes.has(pk));
  }, [follows, popular, building, entries, pubkey, blocks, mutes]);

  const show = (pick: Found, rest: Found[]) => {
    table.shown = pick;
    table.next = rest;
    table.seen.add(keyOf(pick));
    setShown(pick);
    setState('ready');
  };

  const look = (want: Wanted) => {
    stop.current();
    // Someone may have been followed or muted since these were found
    const [first, ...rest] = table.next.filter(pick => people?.includes(pick.kind === 'person' ? pick.person.pubkey : pick.event.pubkey));
    if (first) { show(first, rest); return; }
    if (!ndk || !people || !configured?.length) return;
    setState('looking');
    setShown(null);
    table.shown = null;
    let over = false;
    let end = () => {};
    stop.current = () => { over = true; end(); };
    const round = (n: number) => {
      const filters = luckyFilters(people, want, Math.floor(Date.now() / 1000), n < 2);
      if (over) return;
      if (n === ROUNDS || filters.length === 0) { setState('nothing'); return; }
      const started = Date.now();
      end = collect(ndk, filters, configured, WAIT_MS, update => {
        if (over || (!update.done && Date.now() - started < 1200)) return;
        const picks = luckyPicks(update.events, want, rules, hides, isSpam, table.seen);
        if (picks.length < ENOUGH && !update.done) return;
        end();
        if (picks.length > 0) show(picks[0], picks.slice(1));
        else round(n + 1);
      });
    };
    round(0);
  };

  // The first one comes by itself, as soon as the network is known
  const ready = !!ndk && !!people && !!configured?.length;
  useEffect(() => {
    if (ready && !table.shown) look(table.wanted);
    return () => stop.current();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready]);

  const choose = (want: Wanted) => {
    table.wanted = want;
    table.next = [];
    setWanted(want);
    look(want);
  };

  return (
    <div className="flex h-full flex-col">
      <div className="shrink-0 space-y-3 border-b border-zinc-100 dark:border-zinc-800 px-4 py-3">
        <button
          type="button"
          onClick={() => look(wanted)}
          disabled={!ready || state === 'looking'}
          className="flex w-full items-center justify-center gap-2 rounded-lg bg-accent py-2.5 text-sm font-medium text-white transition-colors hover:bg-accent/90 disabled:opacity-60"
        >
          <IconDice5 size={17} /> {state === 'looking' ? 'Looking...' : 'I am lucky'}
        </button>
        <div className="flex flex-wrap gap-1.5">
          {WANTED.map(want => (
            <button
              key={want}
              type="button"
              aria-pressed={wanted === want}
              disabled={!ready}
              onClick={() => choose(want)}
              className={`rounded-full px-3 py-1 text-xs transition-colors ${
                wanted === want ? 'bg-accent text-white' : 'bg-zinc-100 dark:bg-zinc-800 text-zinc-500 hover:text-zinc-700 dark:hover:text-zinc-300'}`}
            >
              {LABEL[want]}
            </button>
          ))}
        </div>
      </div>
      <div className="flex-1 overflow-y-auto">
        {uncertain ? (
          <div className="px-4 py-10 text-center text-sm text-zinc-500">
            Not enough relays answered to load your follow list.{' '}
            <button type="button" onClick={retry} className="text-accent hover:underline">Retry</button>
          </div>
        ) : state === 'nothing' ? <EmptyState text="Nothing came up this time. Press again." />
          : !shown ? (
            <div>
              <Spinner />
              {!ready && <p className="text-center text-xs text-zinc-400">Finding the people around those you follow...</p>}
            </div>
          ) : shown.kind === 'person' ? <PersonCard key={shown.person.pubkey} me={pubkey} person={shown.person} />
            : (
              <HidesContext.Provider value={hides} key={shown.event.id}>
                <EventCard event={shown.event} />
                <Author me={pubkey} pubkey={shown.event.pubkey} />
              </HidesContext.Provider>
            )}
      </div>
    </div>
  );
}
