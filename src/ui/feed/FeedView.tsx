import { useState, useMemo, useCallback, useEffect, useRef } from 'react';
import { NDKEvent } from '@nostr-dev-kit/ndk';
import { verifyEvent } from 'nostr-tools';
import { IconRepeat } from '@tabler/icons-react';
import { useNDK } from '../../core/ndk';
import { NoteCard } from '../components/NoteCard';
import { ArticleCard } from '../components/ArticleCard';
import { Composer } from '../components/Composer';
import {
  useFeed, useFollows, useBlocks, useMutes, useProfile,
  useWot, usePopular, useCollect, useConfiguredRelays, useStoredFlag,
} from './hooks';
import { encodePubkey, truncateNpub } from '../../core/keys';
import { isSpam } from '../../core/feed/spamFilter';
import { getSpamFilterEnabled } from '../../core/store/spamFilter';
import { getWotEnabled } from '../../core/store/settings';
import { globalMode, globalFilters, NETWORK_KINDS } from '../../core/feed/wot';
import { SHOWN_KINDS } from '../../core/events/media';

function Spinner() {
  return (
    <div className="flex justify-center py-8">
      <div className="w-5 h-5 rounded-full border-2 border-accent border-t-transparent animate-spin" />
    </div>
  );
}

function FindPeopleButton({ onClick }: { onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} className="rounded-lg bg-accent px-4 py-2 text-sm font-medium text-white hover:bg-accent/90">
      Find people to follow
    </button>
  );
}

function EmptyState({ text }: { text: string }) {
  return <p className="text-center text-zinc-400 text-sm py-12">{text}</p>;
}

function mergeWithOptimistic(relayEvents: NDKEvent[], optimistic: NDKEvent[]): NDKEvent[] {
  const relayIds = new Set(relayEvents.map(e => e.id));
  const fresh = optimistic.filter(e => !relayIds.has(e.id));
  return [...fresh, ...relayEvents];
}

type RawNostrEvent = {
  id: string;
  pubkey: string;
  created_at: number;
  kind: number;
  content: string;
  tags: string[][];
  sig: string;
};

function RepostCard({ event }: { event: NDKEvent }) {
  const { ndk } = useNDK();
  const reposterProfile = useProfile(event.pubkey);
  const reposterName = reposterProfile?.displayName ?? reposterProfile?.name ?? truncateNpub(encodePubkey(event.pubkey));
  const [originalEvent, setOriginalEvent] = useState<NDKEvent | null>(null);

  useEffect(() => {
    // Try to parse original event from content (NIP-18)
    try {
      const data = JSON.parse(event.content) as RawNostrEvent;
      // The copy inside a repost is only as good as its author's signature
      if (data.id && data.pubkey && typeof data.kind === 'number' && verifyEvent(data)) {
        const ev = new NDKEvent(ndk ?? undefined, data);
        setOriginalEvent(ev);
        return;
      }
    } catch { /* not JSON */ }

    // Fall back to fetching by e tag
    const eTag = event.tags.find(t => t[0] === 'e');
    if (!eTag?.[1] || !ndk) return;
    let cancelled = false;
    ndk.fetchEvent(eTag[1]).then(ev => {
      if (!cancelled && ev) setOriginalEvent(ev);
    });
    return () => { cancelled = true; };
  }, [event, ndk]);

  const kind = originalEvent?.kind ?? Number(event.tags.find(t => t[0] === 'k')?.[1] ?? 1);
  if (!SHOWN_KINDS.includes(kind)) return null;

  return (
    <div className="border-b border-zinc-100 dark:border-zinc-800">
      <div className="flex items-center gap-1.5 px-4 pt-2 pb-0 text-xs text-zinc-400">
        <IconRepeat size={11} className="text-green-400 shrink-0" />
        <span className="truncate">{reposterName} reposted</span>
      </div>
      {originalEvent
        ? (originalEvent.kind === 30023 ? <ArticleCard event={originalEvent} /> : <NoteCard event={originalEvent} />)
        : <div className="px-4 py-3 text-xs text-zinc-400">Loading...</div>
      }
    </div>
  );
}

function EventCard({ event, onQuote }: { event: NDKEvent; onQuote?: (url: string, eventId: string) => void }) {
  if (event.kind === 6 || event.kind === 16) return <RepostCard event={event} />;
  if (event.kind === 30023) return <ArticleCard event={event} />;
  return <NoteCard event={event} onQuote={onQuote} />;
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

function GlobalFeed({ pubkey, follows, followsUncertain, retryFollows, optimistic, onQuote }: {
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
  const wotEnabled = useStoredFlag('settings', getWotEnabled);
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
  const filters = globalFilters(mode, entries, popular);
  const configured = useConfiguredRelays();
  const update = useCollect(filters, configured, 8000);

  const rawEvents = update?.events ?? [];
  const all = useMemo(
    () => mergeWithOptimistic(rawEvents, optimistic)
      .slice()
      .sort((a, b) => (b.created_at ?? 0) - (a.created_at ?? 0))
      .filter(ev => !blocks.has(ev.pubkey) && !mutes.has(ev.pubkey) && !(spamFilter && isSpam(ev))),
    // rawEvents identity changes on every tick - spread into a stable dep
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [rawEvents.length, optimistic, blocks, mutes, spamFilter],
  );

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
        <button
          type="button"
          onClick={() => setShowAll(true)}
          className="rounded border border-zinc-300 dark:border-zinc-600 px-4 py-2 text-sm font-medium text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800"
        >
          Show everything
        </button>
      </div>
    );
  }

  return (
    <div>
      {mode === 'no-follows' && (
        <div className={BANNER}>
          <span className="text-zinc-500 dark:text-zinc-400">Posts from popular accounts, until you follow someone</span>
          <button onClick={() => setShowAll(true)} className="text-accent hover:underline">
            Show everything
          </button>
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
          <button onClick={() => setShowAll(true)} className="text-accent hover:underline">
            Show everything
          </button>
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
      {all.length === 0 && !update?.done && <Spinner />}
      {all.map(ev => <EventCard key={ev.id} event={ev} onQuote={onQuote} />)}
      {all.length === 0 && update?.done && <EmptyState text="No events yet." />}
    </div>
  );
}

type Tab = 'following' | 'global';

export function FeedView({ pubkey, onFindPeople }: { pubkey: string; onFindPeople: () => void }) {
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
      />

      <div className="flex border-b border-zinc-100 dark:border-zinc-800 shrink-0">
        {(['following', 'global'] as Tab[]).map(t => (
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
          : <GlobalFeed
              key={pubkey}
              pubkey={pubkey}
              follows={follows}
              followsUncertain={followsUncertain}
              retryFollows={retryFollows}
              optimistic={optimistic}
              onQuote={handleQuote}
            />}
      </div>
    </div>
  );
}
