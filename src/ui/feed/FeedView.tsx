import { useEffect, useState, useMemo, useRef } from 'react';
import type { NDKEvent } from '@nostr-dev-kit/ndk';
import { IconArticle, IconFilter, IconFilterFilled } from '@tabler/icons-react';
import { useNav } from '../context/NavContext';
import { FeedFilters, filtersOn } from '../components/FeedFilters';
import { EmptyState, EventCard, Spinner } from './EventCard';
import { OlderPosts, useShown } from './OlderPosts';
import {
  useAllPosts, useFollows, useLastFeed,
  useWot, usePopular, useCollect, useConfiguredRelays, useStoredFlag,
} from './hooks';
import { HidesContext, useFeedRules, useHides } from './rules';
import { isSpam } from '../../core/feed/spamFilter';
import { getSpamFilterEnabled } from '../../core/store/spamFilter';
import { getWotEnabled } from '../../core/store/settings';
import { globalMode, globalFilters, NETWORK_KINDS } from '../../core/feed/wot';
import { hasMedia, MEDIA_KINDS } from '../../core/events/media';
import { articleDate, newestVersions } from '../../core/feed/explore';
import { atLeast, type Level } from '../../core/store/level';

function FindPeopleButton({ onClick }: { onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} className="rounded-lg bg-accent px-4 py-2 text-sm font-medium text-white hover:bg-accent/90">
      Find people to follow
    </button>
  );
}

const FILTERED = 'Your filters hide all that came. Press the funnel above to change them.';
const NONE: NDKEvent[] = [];

function mergeWithOptimistic(relayEvents: NDKEvent[], optimistic: NDKEvent[]): NDKEvent[] {
  const relayIds = new Set(relayEvents.map(e => e.id));
  const fresh = optimistic.filter(e => !relayIds.has(e.id));
  return [...fresh, ...relayEvents];
}

function FollowingFeed({ pubkey, follows, followsUncertain, retryFollows, optimistic, onFindPeople }: {
  pubkey: string;
  follows: string[] | null;
  followsUncertain: boolean;
  retryFollows: () => void;
  optimistic: NDKEvent[];
  onFindPeople: () => void;
}) {
  const hides = useHides(true);
  const { known, keep } = useLastFeed(pubkey);
  const { events, busy, over, older } = useAllPosts(follows, NETWORK_KINDS, known);
  useEffect(() => keep(events), [keep, events]);
  const [shown, showMore] = useShown();
  const all = useMemo(
    () => mergeWithOptimistic(events, optimistic).filter(ev => !hides(ev)),
    [events, optimistic, hides],
  );

  if (follows === null && !followsUncertain) return <Spinner />;
  if (followsUncertain) {
    return (
      <div className="flex flex-col items-center gap-3 px-4 py-10">
        <p className="text-sm text-zinc-500 dark:text-zinc-400">
          Not enough relays answered to load your follow list.
        </p>
        <button
          type="button"
          onClick={retryFollows}
          className="rounded bg-purple-600 px-4 py-2 text-sm font-medium text-white hover:bg-purple-700"
        >
          Retry
        </button>
      </div>
    );
  }
  if ((follows?.length ?? 0) === 0 && optimistic.length === 0) {
    return (
      <div className="text-center pb-12">
        <EmptyState text="You are not following anyone yet." />
        <FindPeopleButton onClick={onFindPeople} />
      </div>
    );
  }

  return (
    <div>
      {all.slice(0, shown).map(ev => <EventCard key={ev.id} event={ev} />)}
      {/* Someone who follows nobody has only the note they just wrote */}
      {!!follows?.length && (
        <OlderPosts have={all.length} shown={shown} busy={busy} over={over} empty={events.length > 0 ? FILTERED : 'No notes from people you follow.'} onShow={showMore} onLoad={older} />
      )}
    </div>
  );
}

const NOTHING_OLDER = () => {}; // these feeds ask once, for the newest
const BANNER = 'flex items-center justify-between px-4 py-2 text-xs border-b border-zinc-100 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900/50';

type Show = 'global' | 'reads' | 'media';

// Notes with a picture or a video in them count as media too: most people post them that way
const SHOWN_IN: Record<Show, number[] | undefined> = { global: undefined, reads: [30023], media: [1, ...MEDIA_KINDS] };
const NOTHING: Record<Show, string> = { global: 'No events yet.', reads: 'No articles yet.', media: 'No pictures or videos yet.' };

function GlobalFeed({ show, again, showAll, onShowAll, pubkey, follows, followsUncertain, retryFollows, optimistic }: {
  show: Show;
  again: number; // goes up when the reader wants the newest
  showAll: boolean; // everyone, not only the network
  onShowAll: () => void;
  pubkey: string;
  follows: string[] | null;
  followsUncertain: boolean;
  retryFollows: () => void;
  optimistic: NDKEvent[];
}) {
  const hides = useHides(show === 'global');
  const spamFilter = useStoredFlag('spam_filter_enabled', getSpamFilterEnabled);
  // Pictures of strangers are never asked for
  const onlyNetwork = show === 'media';
  const wotEnabled = useStoredFlag('settings', getWotEnabled) || onlyNetwork;

  // Global keeps the network it opened with. A new follow counts when the reader asks for the newest.
  const openedWith = useRef<{ again: number; follows: string[] } | null>(null);
  if (follows?.length && openedWith.current?.again !== again) openedWith.current = { again, follows };
  const network = openedWith.current?.follows ?? follows;

  const { entries, building } = useWot(pubkey, network, wotEnabled);

  const mode = globalMode({
    enabled: wotEnabled,
    showAll,
    follows: network,
    uncertain: followsUncertain,
    building,
    entries,
  });

  const popular = usePopular(mode === 'no-follows');
  const filters = globalFilters(mode, entries, popular, SHOWN_IN[show]);
  const configured = useConfiguredRelays();
  const update = useCollect(filters, configured, 8000, again);

  // What was there stays until the relays have answered the new question, but only posts of the same people: those of
  // strangers go at once when the reader goes back to the network
  const scope = mode === 'building' || mode === 'wot' ? 'network' : mode;
  const last = useRef<{ scope: string; events: NDKEvent[] }>({ scope, events: NONE });
  const rawEvents = useMemo(() => {
    const now = update?.events ?? NONE;
    if ((update?.done && update.answered > 0) || last.current.scope !== scope || last.current.events.length === 0) return now;
    return [...new Map([...last.current.events, ...now].map(ev => [ev.id, ev])).values()];
  }, [update, scope]);
  useEffect(() => {
    if ((update?.done && update.answered > 0) || last.current.scope !== scope) last.current = { scope, events: update?.events ?? NONE };
  }, [update, scope]);
  const [drawn, drawMore] = useShown();
  const all = useMemo(
    () => mergeWithOptimistic(rawEvents, optimistic)
      .slice()
      .sort((a, b) => (b.created_at ?? 0) - (a.created_at ?? 0))
      .filter(ev => !hides(ev) && !(spamFilter && show === 'global' && isSpam(ev))),
    [rawEvents, optimistic, hides, spamFilter, show],
  );
  const shown = useMemo(() => {
    if (show === 'media') return all.filter(hasMedia);
    if (show === 'reads') return newestVersions(all).sort((a, b) => articleDate(b) - articleDate(a));
    return all;
  }, [all, show]);

  if (mode === 'loading') return <Spinner />;

  if (mode === 'retry') {
    return (
      <div className="flex flex-col items-center gap-3 px-4 py-10">
        <p className="text-sm text-zinc-500 dark:text-zinc-400">
          Not enough relays answered to load your follow list.
        </p>
        <button
          type="button"
          onClick={retryFollows}
          className="rounded bg-purple-600 px-4 py-2 text-sm font-medium text-white hover:bg-purple-700"
        >
          Retry
        </button>
        {!onlyNetwork && (
          <button
            type="button"
            onClick={() => onShowAll()}
            className="rounded border border-zinc-300 dark:border-zinc-600 px-4 py-2 text-sm font-medium text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800"
          >
            Show everything
          </button>
        )}
      </div>
    );
  }

  return (
    <div>
      {mode === 'no-follows' && (
        <div className={BANNER}>
          <span className="text-zinc-500 dark:text-zinc-400">Posts from popular accounts, until you follow someone</span>
          {!onlyNetwork && (
            <button onClick={() => onShowAll()} className="text-accent hover:underline">
              Show everything
            </button>
          )}
        </div>
      )}
      {mode === 'building' && (
        <div className={BANNER}>
          <span className="text-zinc-500 dark:text-zinc-400">Building your network, the first time takes a moment...</span>
        </div>
      )}
      {shown.length === 0 && !update?.done && <Spinner />}
      {shown.slice(0, drawn).map(ev => <EventCard key={ev.id} event={ev} />)}
      {shown.length > drawn && <OlderPosts have={shown.length} shown={drawn} busy={false} over={false} empty="" onShow={drawMore} onLoad={NOTHING_OLDER} />}
      {shown.length === 0 && update?.done && <EmptyState text={rawEvents.length > 0 && all.length === 0 ? FILTERED : NOTHING[show]} />}
    </div>
  );
}

const OLD_AFTER_MS = 3 * 60_000;

type Tab = 'following' | Show;
const TABS: Tab[] = ['following', 'global', 'reads', 'media'];

const chip = (on: boolean) => `rounded-full px-3 py-1 text-xs transition-colors ${
  on ? 'bg-accent text-white' : 'bg-zinc-100 dark:bg-zinc-800 text-zinc-500 hover:text-zinc-700 dark:hover:text-zinc-300'}`;

export function FeedView({ pubkey, level, onFindPeople, posted }: {
  pubkey: string;
  level: Level;
  onFindPeople: () => void;
  posted: NDKEvent[]; // what the user just posted, before a relay sends it back
}) {
  const { push } = useNav();
  const [chosen, setTab] = useState<Tab>('following');
  // A tab that was opened stays as it was left, with its place on the page
  const [opened, setOpened] = useState<Partial<Record<Tab, { at: number; again: number }>>>({ following: { at: Date.now(), again: 0 } });
  const boxes = useRef<Partial<Record<Tab, HTMLDivElement | null>>>({});
  const [showAll, setShowAll] = useState(false);
  const [filtering, setFiltering] = useState(false);
  const wotEnabled = useStoredFlag('settings', getWotEnabled);
  const filtered = filtersOn(useFeedRules()) || (wotEnabled && showAll);
  const complete = atLeast(level, 'standard');
  const tabs = complete ? TABS : TABS.slice(0, 2);
  const tab = tabs.includes(chosen) ? chosen : 'following';
  const choose = (next: Tab) => {
    const pressedAgain = next === tab;
    if (pressedAgain) boxes.current[next]?.scrollTo({ top: 0 });
    setTab(next);
    setOpened(before => {
      const was = before[next];
      if (was && !pressedAgain && Date.now() - was.at < OLD_AFTER_MS) return before;
      return { ...before, [next]: { at: Date.now(), again: was ? was.again + 1 : 0 } };
    });
  };
  const hidesReposted = useHides();
  const { list: follows, uncertain: followsUncertain, retry: retryFollows } = useFollows(pubkey);

  return (
    <div className="flex flex-col h-full">
      <div className="flex border-b border-zinc-100 dark:border-zinc-800 shrink-0">
        {tabs.map(t => (
          <button
            key={t}
            onClick={() => choose(t)}
            title={tab === t ? 'Press again for the newest' : undefined}
            className={`flex-1 py-2 text-xs font-medium capitalize transition-colors border-b-2 ${
              tab === t
                ? 'border-accent text-accent'
                : 'border-transparent text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-300'
            }`}
          >
            {t}
          </button>
        ))}
        {(complete || filtered) && <button
          type="button"
          onClick={() => setFiltering(f => !f)}
          aria-expanded={filtering}
          aria-label="Filters for the feed"
          title={filtered ? 'Filters for the feed (some are on)' : 'Filters for the feed'}
          className={`px-2.5 transition-colors ${filtered || filtering ? 'text-accent' : 'text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-300'}`}
        >
          {filtered ? <IconFilterFilled size={15} /> : <IconFilter size={15} />}
        </button>}
      </div>

      {filtering && (complete || filtered) && (
        <div className="max-h-[60%] shrink-0 overflow-y-auto border-b border-zinc-100 dark:border-zinc-800 px-4 py-3">
          {wotEnabled && (
            <div className="mb-4 space-y-1.5">
              <p className="text-xs font-medium text-zinc-600 dark:text-zinc-300">Who is in Global{complete ? ' and Reads' : ''}</p>
              <div className="flex gap-1.5">
                <button type="button" aria-pressed={!showAll} onClick={() => setShowAll(false)} className={chip(!showAll)}>Your network</button>
                <button type="button" aria-pressed={showAll} onClick={() => setShowAll(true)} className={chip(showAll)}>Everyone</button>
              </div>
            </div>
          )}
          <FeedFilters />
          <button type="button" onClick={() => setFiltering(false)} className="mt-3 text-xs text-accent hover:underline">Done</button>
        </div>
      )}

      <HidesContext.Provider value={hidesReposted}>
        {tabs.filter(t => opened[t]).map(t => (
          <div key={t} ref={box => { boxes.current[t] = box; }} className={`flex-1 overflow-y-auto ${tab === t ? '' : 'hidden'}`}>
            {t === 'reads' && (
              <button type="button" onClick={() => push({ view: 'write-article' })} className="flex w-full items-center gap-2 border-b border-zinc-100 px-4 py-2 text-left text-xs text-zinc-500 transition-colors hover:text-accent dark:border-zinc-800 dark:text-zinc-400">
                <IconArticle size={15} /> Write an article
              </button>
            )}
            {t === 'following'
              ? <FollowingFeed
                  pubkey={pubkey}
                  onFindPeople={onFindPeople}
                  follows={follows}
                  followsUncertain={followsUncertain}
                  retryFollows={retryFollows}
                  optimistic={posted}
                />
              : <GlobalFeed
                  key={pubkey}
                  show={t}
                  again={opened[t]?.again ?? 0}
                  showAll={showAll}
                  onShowAll={() => setShowAll(true)}
                  pubkey={pubkey}
                  follows={follows}
                  followsUncertain={followsUncertain}
                  retryFollows={retryFollows}
                  optimistic={t === 'global' ? posted : NONE}
                />}
          </div>
        ))}
      </HidesContext.Provider>
    </div>
  );
}
