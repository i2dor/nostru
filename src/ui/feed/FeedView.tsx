import { useState, useMemo, useCallback, useEffect, useRef } from 'react';
import type { NDKEvent } from '@nostr-dev-kit/ndk';
import { Composer } from '../components/Composer';
import type { Clip } from '../../core/clip/clip';
import { ExploreTab } from '../explore/ExploreTab';
import { EmptyState, EventCard, Spinner } from './EventCard';
import {
  useFeed, useFollows, useBlocks, useMutes,
  useWot, usePopular, useCollect, useConfiguredRelays, useStoredFlag,
} from './hooks';
import { isSpam } from '../../core/feed/spamFilter';
import { getSpamFilterEnabled } from '../../core/store/spamFilter';
import { getWotEnabled } from '../../core/store/settings';
import { globalMode, globalFilters, NETWORK_KINDS } from '../../core/feed/wot';
import { hasMedia, MEDIA_KINDS } from '../../core/events/media';
import { articleDate, newestVersions } from '../../core/feed/explore';

function FindPeopleButton({ onClick }: { onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} className="rounded-lg bg-accent px-4 py-2 text-sm font-medium text-white hover:bg-accent/90">
      Find people to follow
    </button>
  );
}

const NONE: NDKEvent[] = [];
const NOBODY: string[] = []; // Explore has something to show without the follow list too

function mergeWithOptimistic(relayEvents: NDKEvent[], optimistic: NDKEvent[]): NDKEvent[] {
  const relayIds = new Set(relayEvents.map(e => e.id));
  const fresh = optimistic.filter(e => !relayIds.has(e.id));
  return [...fresh, ...relayEvents];
}

function FollowingFeed({ follows, followsUncertain, retryFollows, optimistic, onQuote, onFindPeople }: {
  follows: string[] | null;
  followsUncertain: boolean;
  retryFollows: () => void;
  optimistic: NDKEvent[];
  onQuote?: (url: string, eventId: string) => void;
  onFindPeople: () => void;
}) {
  const blocks = useBlocks();
  const mutes = useMutes();
  const filter = useMemo(
    () => ({ kinds: NETWORK_KINDS, authors: follows ?? [], limit: 50 }),
    [follows],
  );
  const { events, eose } = useFeed(filter, follows !== null && follows.length > 0);
  const all = useMemo(
    () => mergeWithOptimistic(events, optimistic).filter(ev => !blocks.has(ev.pubkey) && !mutes.has(ev.pubkey)),
    [events, optimistic, blocks, mutes],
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
  if (!eose && events.length === 0 && optimistic.length === 0) return <Spinner />;
  if (all.length === 0) return <EmptyState text="No recent notes from people you follow." />;

  return <div>{all.map(ev => <EventCard key={ev.id} event={ev} onQuote={onQuote} />)}</div>;
}

const BANNER = 'flex items-center justify-between px-4 py-2 text-xs border-b border-zinc-100 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900/50';

type Show = 'global' | 'reads' | 'media';

// Notes with a picture or a video in them count as media too: most people post them that way
const SHOWN_IN: Record<Show, number[] | undefined> = { global: undefined, reads: [30023], media: [1, ...MEDIA_KINDS] };
const NOTHING: Record<Show, string> = { global: 'No events yet.', reads: 'No articles yet.', media: 'No pictures or videos yet.' };

function GlobalFeed({ show, pubkey, follows, followsUncertain, retryFollows, optimistic, onQuote }: {
  show: Show;
  pubkey: string;
  follows: string[] | null;
  followsUncertain: boolean;
  retryFollows: () => void;
  optimistic: NDKEvent[];
  onQuote?: (url: string, eventId: string) => void;
}) {
  const blocks = useBlocks();
  const mutes = useMutes();
  const spamFilter = useStoredFlag('spam_filter_enabled', getSpamFilterEnabled);
  // Pictures of strangers are never asked for
  const onlyNetwork = show === 'media';
  const wotEnabled = useStoredFlag('settings', getWotEnabled) || onlyNetwork;
  const [showAll, setShowAll] = useState(false);

  // Global keeps the network it opened with. A new follow counts from the next opening.
  const openedWith = useRef<string[] | null>(null);
  if (follows?.length && !openedWith.current) openedWith.current = follows;
  const network = openedWith.current ?? follows;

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
  const update = useCollect(filters, configured, 8000);

  const rawEvents = update?.events ?? [];
  const all = useMemo(
    () => mergeWithOptimistic(rawEvents, optimistic)
      .slice()
      .sort((a, b) => (b.created_at ?? 0) - (a.created_at ?? 0))
      .filter(ev => !blocks.has(ev.pubkey) && !mutes.has(ev.pubkey) && !(spamFilter && show === 'global' && isSpam(ev))),
    // rawEvents identity changes on every tick - spread into a stable dep
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [rawEvents.length, optimistic, blocks, mutes, spamFilter],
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
            onClick={() => setShowAll(true)}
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
            <button onClick={() => setShowAll(true)} className="text-accent hover:underline">
              Show everything
            </button>
          )}
        </div>
      )}
      {mode === 'building' && (
        <div className={BANNER}>
          <span className="text-zinc-500 dark:text-zinc-400">Building your network...</span>
        </div>
      )}
      {mode === 'wot' && (
        <div className={BANNER}>
          <span className="text-zinc-500 dark:text-zinc-400">Showing your network</span>
          {!onlyNetwork && (
            <button onClick={() => setShowAll(true)} className="text-accent hover:underline">
              Show everything
            </button>
          )}
        </div>
      )}
      {mode === 'all' && wotEnabled && (
        <div className={BANNER}>
          <span className="text-zinc-500 dark:text-zinc-400">Showing everything</span>
          <button onClick={() => setShowAll(false)} className="text-accent hover:underline">
            Show your network
          </button>
        </div>
      )}
      {shown.length === 0 && !update?.done && <Spinner />}
      {shown.map(ev => <EventCard key={ev.id} event={ev} onQuote={onQuote} />)}
      {shown.length === 0 && update?.done && <EmptyState text={NOTHING[show]} />}
    </div>
  );
}

type Tab = 'following' | Show | 'explore';
const TABS: Tab[] = ['following', 'global', 'reads', 'media', 'explore'];

export function FeedView({ pubkey, onFindPeople, clip, onClipDone }: {
  pubkey: string;
  onFindPeople: () => void;
  clip?: Clip | null;
  onClipDone?: () => void;
}) {
  const [tab, setTab] = useState<Tab>('following');
  const [optimistic, setOptimistic] = useState<NDKEvent[]>([]);
  const [quoteText, setQuoteText] = useState('');
  const [quoteEventId, setQuoteEventId] = useState('');
  const { list: follows, uncertain: followsUncertain, retry: retryFollows } = useFollows(pubkey);

  const handlePublished = useCallback((event: NDKEvent) => {
    setOptimistic(prev => [event, ...prev]);
  }, []);

  const handleQuote = useCallback((url: string, eventId: string) => {
    setQuoteEventId(eventId);
    setQuoteText(url);
  }, []);

  const handleQuoteConsumed = useCallback(() => {
    setQuoteText('');
    setQuoteEventId('');
  }, []);

  return (
    <div className="flex flex-col h-full">
      <Composer
        onPublished={handlePublished}
        quoteText={quoteText}
        quoteEventId={quoteEventId}
        onQuoteConsumed={handleQuoteConsumed}
        clip={clip}
        onClipDone={onClipDone}
      />

      <div className="flex border-b border-zinc-100 dark:border-zinc-800 shrink-0">
        {TABS.map(t => (
          <button
            key={t}
            onClick={() => setTab(t)}
            className={`flex-1 py-2 text-xs font-medium capitalize transition-colors border-b-2 ${
              tab === t
                ? 'border-accent text-accent'
                : 'border-transparent text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-300'
            }`}
          >
            {t}
          </button>
        ))}
      </div>

      <div className="flex-1 overflow-y-auto">
        {tab === 'following'
          ? <FollowingFeed
              onFindPeople={onFindPeople}
              follows={follows}
              followsUncertain={followsUncertain}
              retryFollows={retryFollows}
              optimistic={optimistic}
              onQuote={handleQuote}
            />
          : tab === 'explore'
          ? <ExploreTab key={pubkey} pubkey={pubkey} follows={followsUncertain ? NOBODY : follows} />
          : <GlobalFeed
              key={`${pubkey}-${tab}`}
              show={tab}
              pubkey={pubkey}
              follows={follows}
              followsUncertain={followsUncertain}
              retryFollows={retryFollows}
              optimistic={tab === 'global' ? optimistic : NONE}
              onQuote={handleQuote}
            />}
      </div>
    </div>
  );
}
