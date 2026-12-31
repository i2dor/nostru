import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { REACTIONS } from '../../core/live/boost';

const FLOATS_MS = 3200;
const AT_ONCE = 30;
const PAUSE_MS = 200;

interface Floating { id: number; emoji: string; right: number }
interface Reacted { floating: Floating[]; counts: Partial<Record<string, number>> } // how many of each came in this live

const NONE: Reacted = { floating: [], counts: {} };
let last = 0;
let reacted = NONE;
const watchers = new Set<() => void>();
const set = (next: Reacted) => { reacted = next; for (const tell of watchers) tell(); };
const watch = (tell: () => void) => { watchers.add(tell); return () => { watchers.delete(tell); }; };
const useReacted = () => useSyncExternalStore(watch, () => reacted);

// Lets one rise over the picture, whoever sent it, and counts it
export function floatReaction(emoji: string): void {
  const one = { id: ++last, emoji, right: 6 + Math.random() * 30 };
  set({
    floating: reacted.floating.length < AT_ONCE ? [...reacted.floating, one] : reacted.floating,
    counts: { ...reacted.counts, [emoji]: (reacted.counts[emoji] ?? 0) + 1 },
  });
  setTimeout(() => set({ ...reacted, floating: reacted.floating.filter(f => f !== one) }), FLOATS_MS);
}

export const forgetReactions = () => set(NONE); // another live

function Rising({ emoji, right }: { emoji: string; right: number }) {
  const span = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    // Who asked the computer for less motion sees it too, in one place
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const at = (y: number, size: number) => (still ? 'none' : `translateY(${y}rem) scale(${size})`);
    const run = span.current?.animate([
      { opacity: 0, transform: at(0, 0.5) },
      { opacity: 1, transform: at(-1.5, 1.2), offset: 0.12 },
      { opacity: 1, transform: at(-7, 1), offset: 0.7 },
      { opacity: 0, transform: at(-11, 1) },
    ], { duration: FLOATS_MS, easing: 'ease-out', fill: 'forwards' });
    return () => run?.cancel();
  }, []);
  return <span ref={span} className="absolute bottom-10 text-5xl drop-shadow-lg" style={{ right: `${right}%` }}>{emoji}</span>;
}

export function FloatingReactions() {
  const { floating } = useReacted();
  return (
    <div aria-hidden className="pointer-events-none absolute inset-0 z-10 overflow-hidden">
      {floating.map(one => <Rising key={one.id} {...one} />)}
    </div>
  );
}

function ReactionButton({ emoji, count, onSend }: { emoji: string; count: number; onSend: (emoji: string) => void }) {
  const face = useRef<HTMLSpanElement>(null);
  const [paused, setPaused] = useState(false);
  useEffect(() => {
    if (!paused) return;
    const timer = setTimeout(() => setPaused(false), PAUSE_MS);
    return () => clearTimeout(timer);
  }, [paused]);
  // The button itself answers the click, also where the picture is small or out of sight
  const press = () => {
    if (paused) return;
    setPaused(true);
    face.current?.animate([{ transform: 'scale(1)' }, { transform: 'scale(1.7) rotate(-8deg)' }, { transform: 'scale(1)' }], { duration: 300, easing: 'ease-out' });
    floatReaction(emoji);
    onSend(emoji);
  };
  return (
    <button type="button" onClick={press} aria-label={count ? `React with ${emoji}, ${count} so far` : `React with ${emoji}`}
      className={`flex items-center gap-1 rounded-full px-2 py-1 text-lg leading-none transition-colors ${count ? 'bg-accent/10' : 'hover:bg-zinc-100 dark:hover:bg-zinc-800'}`}>
      <span ref={face} className="inline-block">{emoji}</span>
      {count > 0 && <span className="text-xs font-medium tabular-nums text-accent">{count.toLocaleString()}</span>}
    </button>
  );
}

export function ReactionBar({ onSend }: { onSend: (emoji: string) => void }) {
  const { counts } = useReacted();
  return (
    <div className="flex flex-wrap items-center gap-1" title="Everyone in this live sees it, and nobody else">
      {REACTIONS.map(emoji => <ReactionButton key={emoji} emoji={emoji} count={counts[emoji] ?? 0} onSend={onSend} />)}
    </div>
  );
}
