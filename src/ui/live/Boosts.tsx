import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { IconBolt } from '@tabler/icons-react';
import { bubbleMs, staying, type LiveZap } from '../../core/live/boost';
import { exactTime } from '../../core/time';
import { useProfile } from '../feed/hooks';
import { useName } from './names';
import { seconds } from './useLive';

const JUST_NOW = 15;     // seconds: older ones came before the user did
const CLOCK_MS = 10_000;
const MOST_CHIPS = 12;

function Face({ pubkey, size }: { pubkey: string | null; size: string }) {
  const picture = useProfile(pubkey ?? '')?.picture;
  const [gone, setGone] = useState(false);
  return picture && !gone
    ? <img src={picture} alt="" onError={() => setGone(true)} className={`${size} shrink-0 rounded-full object-cover`} />
    : <span className={`${size} flex shrink-0 items-center justify-center rounded-full bg-black/20`}><IconBolt size={14} /></span>;
}

function Bubble({ zap }: { zap: LiveZap }) {
  const name = useName(zap.by);
  const large = zap.sats >= 1000;
  return (
    <div role="status" className={`pointer-events-none absolute left-1/2 z-10 flex w-max max-w-[90%] -translate-x-1/2 animate-boost items-center gap-3 rounded-2xl bg-gradient-to-r from-amber-500 to-orange-500 text-white shadow-xl motion-reduce:animate-none ${large ? 'top-[12%] px-5 py-3 ring-4 ring-amber-300/50' : 'top-3 px-3.5 py-2'}`}>
      <Face pubkey={zap.by} size={large ? 'h-12 w-12' : 'h-8 w-8'} />
      <span className="min-w-0">
        <span className={`flex items-center gap-1 font-bold ${large ? 'text-xl' : 'text-sm'}`}><IconBolt size={large ? 22 : 15} className="shrink-0" /> {zap.sats.toLocaleString()} sats</span>
        <span className="block truncate text-xs font-medium">{name}</span>
        {zap.words && <span className={`line-clamp-2 break-words ${large ? 'text-sm' : 'text-xs'}`}>{zap.words}</span>}
      </span>
    </div>
  );
}

// One after the other, each new zap over the picture
export function Boosts({ zaps, screen }: { zaps: LiveZap[]; screen: HTMLElement | null }) {
  const [now, setNow] = useState<LiveZap | null>(null);
  const seen = useRef(new Set<string>());
  const waiting = useRef<LiveZap[]>([]);
  useEffect(() => {
    for (const zap of zaps) {
      if (seen.current.has(zap.id)) continue;
      seen.current.add(zap.id);
      if (zap.at >= seconds() - JUST_NOW) waiting.current.push(zap);
    }
    if (!now && waiting.current.length) setNow(waiting.current.shift()!);
  }, [zaps, now]);
  useEffect(() => {
    if (!now) return;
    const timer = setTimeout(() => setNow(null), bubbleMs(now.sats));
    return () => clearTimeout(timer);
  }, [now]);
  return now && screen ? createPortal(<Bubble key={now.id} zap={now} />, screen) : null;
}

function Chip({ zap, open, onOpen }: { zap: LiveZap; open: boolean; onOpen: () => void }) {
  const name = useName(zap.by);
  return (
    <button type="button" onClick={onOpen} aria-expanded={open} title={exactTime(zap.at)}
      className={`flex shrink-0 items-center gap-1.5 rounded-full bg-gradient-to-r from-amber-500 to-orange-500 py-1 pl-1 pr-3 text-xs text-white transition ${open ? 'ring-2 ring-amber-300' : 'hover:brightness-110'}`}>
      <Face pubkey={zap.by} size="h-6 w-6" />
      <span className="font-bold tabular-nums">{zap.sats.toLocaleString()}</span>
      <span className="max-w-[8rem] truncate">{name}</span>
    </button>
  );
}

// Above the chat: all zaps together, and the larger ones for as long as they stay
export function ZapBar({ zaps }: { zaps: LiveZap[] }) {
  const [now, setNow] = useState(seconds);
  const [open, setOpen] = useState<string | null>(null);
  useEffect(() => {
    const tick = setInterval(() => setNow(seconds()), CLOCK_MS);
    return () => clearInterval(tick);
  }, []);
  if (zaps.length === 0) return null;
  const chips = staying(zaps, now).slice(0, MOST_CHIPS);
  const shown = chips.find(zap => zap.id === open);
  const total = zaps.reduce((sum, zap) => sum + zap.sats, 0);
  return (
    <div className="shrink-0 border-b border-zinc-100 px-4 py-2 dark:border-zinc-800">
      <div className="flex items-center gap-2 overflow-x-auto">
        <span className="shrink-0 text-xs text-zinc-500" title={`From ${zaps.length} ${zaps.length === 1 ? 'zap' : 'zaps'}`}><IconBolt size={13} className="mr-0.5 inline text-zap" />{total.toLocaleString()} sats</span>
        {chips.map(zap => <Chip key={zap.id} zap={zap} open={zap.id === open} onOpen={() => setOpen(before => (before === zap.id ? null : zap.id))} />)}
      </div>
      {shown && <p className="break-words pt-1.5 text-sm text-zinc-700 dark:text-zinc-300">{shown.words || 'No message with this zap.'}</p>}
    </div>
  );
}
