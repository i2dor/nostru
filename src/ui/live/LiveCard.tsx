import { useState } from 'react';
import type { NDKEvent } from '@nostr-dev-kit/ndk';
import { IconAlertTriangle, IconBolt, IconBroadcast } from '@tabler/icons-react';
import { readLive, type Live } from '../../core/events/live';
import { warningOf } from '../../core/events/media';
import { exactTime } from '../../core/time';
import { useAccount } from '../context/AccountContext';
import { ZapModal } from '../components/ZapModal';
import { useNav } from '../context/NavContext';
import { useFeedRules } from '../feed/rules';
import { useName } from './names';

export function LiveState({ live }: { live: Live }) {
  if (live.status === 'live') {
    return (
      <span className="flex items-center gap-1.5 text-xs">
        <span className="rounded bg-red-500 px-1.5 py-px text-[10px] font-semibold uppercase tracking-wide text-white">Live</span>
        {live.viewers !== undefined && <span className="text-zinc-400">{live.viewers.toLocaleString()} watching</span>}
      </span>
    );
  }
  if (live.status === 'planned') return <span className="text-xs text-accent">{live.starts ? `Starts ${exactTime(live.starts)}` : 'Announced'}</span>;
  return <span className="text-xs text-zinc-400">Ended</span>;
}

// Anyone can write someone else's name on a live. What the host did not sign says who announced it.
export function Announced({ live }: { live: Live }) {
  const by = useName(live.by);
  return live.agreed ? null : <span className="block truncate text-xs text-zinc-400">Announced by {by}</span>;
}

// One live in a list, or where a post names it
export function LiveCard(props: { event: NDKEvent; framed?: boolean }) {
  const live = readLive(props.event);
  if (!props.framed || live?.status !== 'live') return <Card {...props} />;
  return (
    <div className="mt-1 overflow-hidden rounded-xl border border-zinc-200 dark:border-zinc-700">
      <Card event={props.event} open />
      <Actions event={props.event} host={live.host} />
    </div>
  );
}

// In a post: straight in, or a zap for the host, which those in the live see
function Actions({ event, host }: { event: NDKEvent; host: string }) {
  const { push } = useNav();
  const { session } = useAccount();
  const [zapping, setZapping] = useState(false);
  const mine = session.status === 'unlocked' && session.account.pubkey === host;
  const button = 'flex items-center gap-1.5 rounded-full px-4 py-1.5 text-xs font-semibold text-white transition-colors';
  return (
    <div className="flex gap-2 px-3 pb-3" onClick={e => e.stopPropagation()}>
      <button type="button" onClick={() => push({ view: 'live', event })} className={`${button} bg-red-500 hover:bg-red-600`}><IconBroadcast size={14} /> {mine ? 'Show it' : 'Watch'}</button>
      {!mine && <button type="button" onClick={() => setZapping(true)} className={`${button} bg-zap hover:bg-zap/90`}><IconBolt size={14} /> Zap</button>}
      {zapping && <ZapModal event={event} to={host} onClose={() => setZapping(false)} />}
    </div>
  );
}

function Card({ event, framed, open }: { event: NDKEvent; framed?: boolean; open?: boolean }) {
  const { push } = useNav();
  const { sensitive } = useFeedRules();
  const [noPicture, setNoPicture] = useState(false);
  const live = readLive(event);
  const host = useName(live?.host ?? event.pubkey);
  if (!live) return <p className="text-xs italic text-zinc-400">This live cannot be read.</p>;
  const warning = sensitive === 'show' ? null : warningOf(event.tags, `${live.title} ${live.summary}`);
  return (
    <button
      type="button"
      onClick={e => { e.stopPropagation(); push({ view: 'live', event }); }}
      className={`flex w-full items-start gap-3 text-left transition-colors ${open ? 'px-3 py-2 hover:bg-zinc-50 dark:hover:bg-zinc-900' : framed
        ? 'mt-1 rounded-xl border border-zinc-200 dark:border-zinc-700 px-3 py-2 hover:border-zinc-300 dark:hover:border-zinc-600'
        : 'border-b border-zinc-200 dark:border-zinc-800 px-4 py-3 hover:bg-zinc-50 dark:hover:bg-zinc-900'}`}
    >
      <span className="flex h-14 w-24 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-accent/10 text-accent">
        {live.picture && !noPicture && !warning
          ? <img src={live.picture} alt="" loading="lazy" className="h-full w-full object-cover" onError={() => setNoPicture(true)} />
          : warning ? <IconAlertTriangle size={20} className="text-amber-500" /> : <IconBroadcast size={20} />}
      </span>
      <span className="min-w-0 flex-1 space-y-0.5">
        <LiveState live={live} />
        <span className="line-clamp-2 break-words text-sm font-medium leading-snug">{live.title}</span>
        <span className="block truncate text-xs text-zinc-500">{host}</span>
        <Announced live={live} />
        {live.direct && live.status === 'live' && <span className="block truncate text-xs text-zinc-400">{live.asks ? 'For the people they follow, others can ask' : 'For the people they follow'}</span>}
        {warning && <span className="block truncate text-xs text-amber-600 dark:text-amber-400">Content warning{warning.reason ? `: ${warning.reason}` : ''}</span>}
      </span>
    </button>
  );
}
