import { useEffect, useMemo, useState } from 'react';
import type { NDKFilter } from '@nostr-dev-kit/ndk';
import { useNDK } from '../../core/ndk';
import { findMessageRelays } from '../../core/dm/relays';
import { SHOWN_KINDS } from '../../core/events/media';
import { addressOfEvent, newestVersions, rankLiked, type FeedItems, type FeedService } from '../../core/feed/explore';
import { askFeedService, type ServiceAnswer } from '../../core/feed/feedService';
import { getWotEnabled } from '../../core/store/settings';
import { EmptyState, EventCard, Spinner } from '../feed/EventCard';
import { HidesContext, useHides } from '../feed/rules';
import { useCollect, useConfiguredRelays, useFollows, useStoredFlag, useWot } from '../feed/hooks';

const DAY = 24 * 3600;
const AUTHORS_PER_FILTER = 250;
const PEOPLE_ASKED = 1000;

// Posts in the order given, with a line above each when there is something to say about it
function ItemList({ items, notes }: { items: FeedItems; notes?: Map<string, string> }) {
  const configured = useConfiguredRelays();
  const filters = useMemo<NDKFilter[]>(() => [
    ...(items.ids.length ? [{ ids: items.ids, kinds: SHOWN_KINDS as number[] }] : []),
    ...items.addresses.filter(a => SHOWN_KINDS.includes(a.kind)).slice(0, 30).map(a => ({ kinds: [a.kind as number], authors: [a.pubkey], '#d': [a.d] })),
  ], [items]);
  const update = useCollect(filters.length ? filters : null, configured, 8000);
  const hides = useHides();
  const events = useMemo(() => {
    const place = new Map([...items.ids, ...items.addresses.map(a => `${a.kind}:${a.pubkey}:${a.d}`)].map((key, i) => [key, i]));
    const at = (ev: { id: string }) => place.get(ev.id) ?? place.get(addressOfEvent(ev as Parameters<typeof addressOfEvent>[0])) ?? place.size;
    const all = update?.events ?? [];
    const fixed = all.filter(ev => place.has(ev.id));
    return [...fixed, ...newestVersions(all.filter(ev => !place.has(ev.id)))]
      .filter(ev => !hides(ev))
      .sort((a, b) => at(a) - at(b));
  }, [update, items, hides]);

  if (filters.length === 0) return <EmptyState text="This feed is empty." />;
  if (events.length === 0) return update?.done ? <EmptyState text={update.events.length > 0 ? 'Your filters hide these posts.' : 'Your relays do not have these posts.'} /> : <Spinner />;
  return (
    <HidesContext.Provider value={hides}>
      {events.map(ev => (
        <div key={ev.id}>
          {notes?.get(ev.id) && <p className="px-4 pt-2 text-xs text-zinc-400">{notes.get(ev.id)}</p>}
          <EventCard event={ev} />
        </div>
      ))}
    </HidesContext.Provider>
  );
}

function Head({ title, about }: { title: string; about: string }) {
  return (
    <div className="border-b border-zinc-100 dark:border-zinc-800 px-4 py-3">
      <h1 className="text-base font-medium">{title}</h1>
      {about && <p className="mt-1 line-clamp-3 break-words text-xs leading-relaxed text-zinc-500">{about}</p>}
    </div>
  );
}

// The most liked posts of the last day, counted here from the likes and reposts of people close to the user
export function PopularView({ pubkey }: { pubkey: string }) {
  const [since] = useState(() => Math.floor(Date.now() / 1000) - DAY);
  const configured = useConfiguredRelays();
  const { list: follows, uncertain, retry } = useFollows(pubkey);
  const wotEnabled = useStoredFlag('settings', getWotEnabled);
  const { entries, building } = useWot(pubkey, follows, wotEnabled);
  const people = wotEnabled ? (building ? [] : entries) : follows ?? [];
  const filters = useMemo(() => {
    const out: NDKFilter[] = [];
    for (let i = 0; i < Math.min(people.length, PEOPLE_ASKED); i += AUTHORS_PER_FILTER) {
      out.push({ kinds: [6, 7, 16], authors: people.slice(i, Math.min(i + AUTHORS_PER_FILTER, PEOPLE_ASKED)), since, limit: 500 });
    }
    return out.length ? out : null;
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [people.length, people[0], since]);
  const update = useCollect(filters, configured, 8000);
  const ranked = useMemo(() => (update?.done ? rankLiked(update.events) : null), [update]);
  const items = useMemo(() => ranked && { ids: ranked.map(r => r.id), addresses: [] }, [ranked]);
  const notes = useMemo(
    () => new Map(ranked?.map(r => [r.id, r.people === 1 ? 'Liked by one person close to you' : `Liked by ${r.people} people close to you`])),
    [ranked],
  );
  return (
    <div className="h-full overflow-y-auto">
      <Head title="Popular in your network" about="What the people close to you liked and reposted most in the last day. Nostru counts it here, no server is asked for a ranking." />
      {uncertain ? (
        <div className="px-4 py-10 text-center text-sm text-zinc-500">
          Not enough relays answered to load your follow list.{' '}
          <button type="button" onClick={retry} className="text-accent hover:underline">Retry</button>
        </div>
      ) : follows?.length === 0 ? <EmptyState text="Follow a few people first. This feed is made from what they like." />
        : items ? <ItemList items={items} notes={notes} /> : <Spinner />}
    </div>
  );
}

const PROBLEM: Record<Exclude<ServiceAnswer['status'], 'feed'>, string> = {
  silent: 'This service did not answer. It may be switched off.',
  payment: 'This service asks for a payment. Nostru does not pay for feeds.',
  error: 'This service could not make the feed.',
};

export function ServiceFeedView({ service, pubkey }: { service: FeedService; pubkey: string }) {
  const { ndk } = useNDK();
  const configured = useConfiguredRelays();
  const [allowed, setAllowed] = useState(!service.personal);
  const [round, setRound] = useState(0);
  const [answer, setAnswer] = useState<ServiceAnswer | null>(null);

  useEffect(() => {
    if (!ndk || !allowed || !configured?.length) return;
    setAnswer(null);
    const own = findMessageRelays(ndk, service.pubkey).then(found => found.reads.slice(0, 3));
    return askFeedService(service, configured, service.personal ? pubkey : null, own, setAnswer);
  }, [ndk, allowed, configured, round, service, pubkey]);

  return (
    <div className="h-full overflow-y-auto">
      <Head title={service.name} about={service.about} />
      {!allowed ? (
        <div className="space-y-3 px-4 py-6 text-sm text-zinc-500">
          <p>This feed is made for one person, so the service needs your public key. It then knows that you asked for the feed, and relays can see it too.</p>
          <button type="button" onClick={() => setAllowed(true)} className="rounded-lg bg-accent px-4 py-2 text-sm font-medium text-white hover:bg-accent/90">
            Send my public key
          </button>
        </div>
      ) : !answer ? (
        <div>
          <Spinner />
          <p className="text-center text-xs text-zinc-400">Waiting for the service, up to half a minute...</p>
        </div>
      ) : answer.status === 'feed' ? <ItemList items={answer.items} /> : (
        <div className="px-4 py-10 text-center text-sm text-zinc-500">
          <p>{PROBLEM[answer.status]}</p>
          {answer.status !== 'payment' && (
            <button type="button" onClick={() => setRound(r => r + 1)} className="mt-2 text-accent hover:underline">Try again</button>
          )}
        </div>
      )}
    </div>
  );
}
