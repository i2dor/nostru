import { useMemo, useState } from 'react';
import type { Pack } from '../../core/feed/explore';
import { choosePeople, type Person } from '../../core/feed/popular';
import { buildGlobalFilters } from '../../core/feed/wot';
import { EmptyState, EventCard, Spinner } from '../feed/EventCard';
import { HidesContext, useHides } from '../feed/rules';
import { useCollect, useConfiguredRelays, useFollows, useProfile } from '../feed/hooks';
import { useNav } from '../context/NavContext';
import { encodePubkey, truncateNpub } from '../../core/keys';
import { PersonRow, useFollowMany } from '../screens/FollowSuggestions';

function Posts({ pack }: { pack: Pack }) {
  const configured = useConfiguredRelays();
  const update = useCollect(buildGlobalFilters(pack.people), configured, 8000);
  const hides = useHides();
  const events = useMemo(
    () => (update?.events ?? []).filter(ev => !hides(ev)).sort((a, b) => (b.created_at ?? 0) - (a.created_at ?? 0)),
    [update, hides],
  );
  if (events.length === 0) return update?.done ? <EmptyState text="No recent posts from these people." /> : <Spinner />;
  return <HidesContext.Provider value={hides}>{events.map(ev => <EventCard key={ev.id} event={ev} />)}</HidesContext.Provider>;
}

function People({ pack, pubkey }: { pack: Pack; pubkey: string }) {
  const configured = useConfiguredRelays();
  const update = useCollect([{ kinds: [0], authors: pack.people }], configured, 8000);
  const { list: follows, uncertain, retry } = useFollows(pubkey);
  const { followMany, busy, error } = useFollowMany(pubkey);
  // Everyone new is picked at first. This holds the ones that the user took off.
  const [left, setLeft] = useState<Set<string>>(new Set());
  const [done, setDone] = useState(0);

  const people = useMemo<Person[]>(() => {
    const named = choosePeople(update?.events ?? [], pack.people, pack.people.length);
    const known = new Set(named.map(p => p.pubkey));
    const rest = pack.people.filter(pk => !known.has(pk)).map(pk => ({ pubkey: pk, name: truncateNpub(encodePubkey(pk)), about: '' }));
    return [...named, ...rest];
  }, [update, pack.people]);
  const already = new Set(follows ?? []);
  const fresh = people.filter(p => p.pubkey !== pubkey && !already.has(p.pubkey));
  const picked = fresh.filter(p => !left.has(p.pubkey)).map(p => p.pubkey);

  const toggle = (pk: string) => setLeft(old => {
    const next = new Set(old);
    if (!next.delete(pk)) next.add(pk);
    return next;
  });

  return (
    <div>
      <div className="sticky top-0 z-10 space-y-1 border-b border-zinc-100 dark:border-zinc-800 bg-white dark:bg-zinc-950 px-4 py-3">
        {uncertain ? (
          <p className="text-xs text-zinc-500">
            Not enough relays answered to load your follow list.{' '}
            <button type="button" onClick={retry} className="text-accent hover:underline">Retry</button>
          </p>
        ) : follows && fresh.length === 0 ? (
          <p className="text-xs text-zinc-500">{done > 0 ? `You now follow ${done} more.` : 'You follow all of them.'}</p>
        ) : (
          <button
            type="button"
            disabled={!follows || busy || picked.length === 0}
            onClick={() => void followMany(picked, () => setDone(picked.length))}
            className="w-full rounded-lg bg-accent py-2.5 text-sm font-medium text-white transition-colors hover:bg-accent/90 disabled:opacity-50"
          >
            {busy ? 'Saving...' : picked.length === 0 ? 'Pick someone' : `Follow ${picked.length}`}
          </button>
        )}
        {error && <p role="alert" className="text-xs text-red-500">{error}</p>}
      </div>
      <div className="space-y-2 px-4 py-3">
        {people.map(p => already.has(p.pubkey) || p.pubkey === pubkey
          ? <PersonRow key={p.pubkey} person={p} note={p.pubkey === pubkey ? 'You' : 'Following'} picked onToggle={() => {}} />
          : <PersonRow key={p.pubkey} person={p} picked={!left.has(p.pubkey)} onToggle={() => toggle(p.pubkey)} />)}
      </div>
    </div>
  );
}

export function PackView({ pack, pubkey }: { pack: Pack; pubkey: string }) {
  const { push } = useNav();
  const maker = useProfile(pack.maker);
  const [part, setPart] = useState<'posts' | 'people'>('posts');
  const name = maker?.displayName ?? maker?.name ?? truncateNpub(encodePubkey(pack.maker));
  return (
    <div className="flex h-full flex-col">
      <div className="shrink-0 px-4 pt-3 pb-2">
        <h1 className="text-base font-medium">{pack.title}</h1>
        {pack.about && <p className="mt-1 line-clamp-3 break-words text-xs leading-relaxed text-zinc-500">{pack.about}</p>}
        <p className="mt-1 text-xs text-zinc-400">
          Made by <button type="button" onClick={() => push({ view: 'profile', pubkey: pack.maker })} className="text-accent hover:underline">{name}</button>
        </p>
      </div>
      <div className="flex shrink-0 border-b border-zinc-100 dark:border-zinc-800">
        {(['posts', 'people'] as const).map(t => (
          <button
            key={t}
            type="button"
            onClick={() => setPart(t)}
            className={`flex-1 border-b-2 py-2 text-xs font-medium transition-colors ${
              part === t ? 'border-accent text-accent' : 'border-transparent text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-300'
            }`}
          >
            {t === 'posts' ? 'Posts' : `People (${pack.people.length})`}
          </button>
        ))}
      </div>
      <div className="flex-1 overflow-y-auto">
        {part === 'posts' ? <Posts pack={pack} /> : <People pack={pack} pubkey={pubkey} />}
      </div>
    </div>
  );
}
