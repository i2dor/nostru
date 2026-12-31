import { useMemo, useState } from 'react';
import { IconSearch } from '@tabler/icons-react';
import { LIVE_KIND, matchesLive, openLives, sortLives } from '../../core/events/live';
import { getWotEnabled } from '../../core/store/settings';
import { EmptyState, Spinner } from '../feed/EventCard';
import { useCollect, useConfiguredRelays, useFollows, useStoredFlag, useWot } from '../feed/hooks';
import { HidesContext, useHides } from '../feed/rules';
import { GoLiveRow } from './GoLiveRow';
import { LiveCard } from './LiveCard';
import { useNames } from './names';
import { seconds } from './useLive';

const HEADING = 'px-4 pt-3 pb-1 text-[11px] font-semibold uppercase tracking-wide text-zinc-400';
const NOBODY: string[] = [];
const CLOSE = 500;             // people of the network whose lives are asked for by name
const ON_NOW = 3600;           // whoever is live says so again within the hour
const ANNOUNCED = 14 * 86400;

export function LivesScreen({ pubkey }: { pubkey: string }) {
  const { list, uncertain } = useFollows(pubkey);
  const hides = useHides();
  return (
    <HidesContext.Provider value={hides}>
      <div className="h-full overflow-y-auto"><Lives key={pubkey} pubkey={pubkey} follows={uncertain ? NOBODY : list} /></div>
    </HidesContext.Provider>
  );
}

// The lives of now and those that were announced: first those of the user's network
function Lives({ pubkey, follows }: { pubkey: string; follows: string[] | null }) {
  const configured = useConfiguredRelays();
  const wotEnabled = useStoredFlag('settings', getWotEnabled);
  const { entries, building } = useWot(pubkey, follows, wotEnabled);
  const network = wotEnabled ? entries : follows ?? [];
  const ready = follows !== null && (!wotEnabled || follows.length === 0 || !building);
  const hides = useHides();
  const [asked, setAsked] = useState(seconds);
  const [others, setOthers] = useState(false);

  const kinds = [LIVE_KIND as number];
  const close = network.slice(0, CLOSE);
  const update = useCollect(ready ? [
    { kinds, since: asked - ON_NOW, limit: 200 },
    { kinds, since: asked - ANNOUNCED, limit: 200 },
    ...(close.length ? [
      { kinds, '#p': close, since: asked - ANNOUNCED, limit: 200 },
      { kinds, authors: close, since: asked - ANNOUNCED, limit: 200 },
    ] : []),
  ] : null, configured, 8000, asked);

  const [near, far] = useMemo(() => {
    const people = new Set([pubkey, ...network]);
    const all = sortLives(openLives(update?.events ?? []).filter(({ event, live }) =>
      live.host === pubkey || (!hides(event) && !hides({ pubkey: live.host, content: '', tags: [] }))));
    const isNear = (l: (typeof all)[number]) => people.has(l.live.host) || people.has(l.live.by);
    return [all.filter(isNear), all.filter(l => !isNear(l) && !l.live.direct)];
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [update, hides, pubkey, network.length]);

  const [words, setWords] = useState('');
  const searching = words.trim() !== '';
  const names = useNames(searching ? [...near, ...far].map(l => l.live.host) : NOBODY);
  const found = searching ? [...near, ...far].filter(l => matchesLive(words, l.live, l.event.tags, names.get(l.live.host))) : [];

  const again = (
    <button type="button" onClick={() => setAsked(before => Math.max(seconds(), before + 1))} className="px-4 py-3 text-xs text-accent hover:underline">Look again</button>
  );
  if (near.length + far.length === 0) {
    return (
      <div>
        <GoLiveRow pubkey={pubkey} />
        {update?.done ? <div className="text-center"><EmptyState text="No one is live on your relays right now." />{again}</div> : <Spinner />}
      </div>
    );
  }
  return (
    <div>
      <GoLiveRow pubkey={pubkey} />
      <label className="mx-4 mt-3 flex items-center gap-2 rounded-full border border-zinc-200 px-3 py-1.5 focus-within:border-accent dark:border-zinc-700">
        <IconSearch size={15} className="shrink-0 text-zinc-400" />
        <input type="search" value={words} onChange={e => setWords(e.target.value)} onKeyDown={e => { if (e.key === 'Escape') setWords(''); }}
          placeholder="Search the lives: title, host, #topic" aria-label="Search the lives" className="min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-zinc-400" />
      </label>
      {searching ? (
        <>
          <p role="status" className={HEADING}>{found.length === 1 ? '1 live' : `${found.length} lives`}</p>
          {found.map(l => <LiveCard key={l.live.address} event={l.event} />)}
          {found.length === 0 && <EmptyState text="None of the lives of now fits. Try fewer words." />}
        </>
      ) : (
      <>
      {near.length > 0 && <p className={HEADING}>From your network</p>}
      {near.map(l => <LiveCard key={l.live.address} event={l.event} />)}
      {far.length > 0 && <p className={HEADING}>From other people</p>}
      {(near.length === 0 || others) && far.map(l => <LiveCard key={l.live.address} event={l.event} />)}
      {near.length > 0 && !others && far.length > 0 && (
        <button type="button" onClick={() => setOthers(true)} className="px-4 py-3 text-xs text-accent hover:underline">Show {far.length} more</button>
      )}
      </>
      )}
      {update?.done && again}
    </div>
  );
}
