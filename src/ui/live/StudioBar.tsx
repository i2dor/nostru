import { useState } from 'react';
import type { NDKEvent } from '@nostr-dev-kit/ndk';
import { IconSend } from '@tabler/icons-react';
import { addressOf } from '../../core/events/deletion';
import { useQuote } from '../context/QuoteContext';
import { endLive, useStudio } from './studio';

// "End the live", with a second click
export function EndButton({ className = '' }: { className?: string }) {
  const { onAir } = useStudio();
  const [sure, setSure] = useState(false);
  return (
    <button type="button" disabled={onAir?.ending} onBlur={() => setSure(false)}
      onClick={() => { if (sure) void endLive(); else setSure(true); }}
      className={`shrink-0 rounded-full bg-red-600 px-3 py-1 text-xs font-medium text-white transition-colors hover:bg-red-700 disabled:opacity-60 ${className}`}>
      {onAir?.ending ? 'Ending...' : sure ? 'End it now?' : 'End the live'}
    </button>
  );
}

// As often as there is something new: the title and the link are put in, the user says the rest
export function TellButton({ className = '' }: { className?: string }) {
  const { onAir } = useStudio();
  const quote = useQuote();
  if (!quote || !onAir || onAir.ending) return null;
  return (
    <button type="button" onClick={() => quote(onAir.event)} title="Write a post with a link to your live"
      className={`flex shrink-0 items-center gap-1.5 rounded-full bg-accent px-3 py-1 text-xs font-medium text-white transition-colors hover:bg-accent/90 ${className}`}>
      <IconSend size={13} /> Tell people
    </button>
  );
}

// On every screen of the tab that is live, but not where the live itself is open
export function StudioBar({ on, onShow }: { on?: { view: string; event?: NDKEvent }[]; onShow?: (event: NDKEvent) => void }) {
  const { onAir, viewers, knocks } = useStudio();
  if (!onAir || on?.some(o => o.view === 'live' && o.event && addressOf(o.event) === onAir.address)) return null;
  const watching = viewers.filter(v => v.watching).length;
  const hands = viewers.filter(v => v.hand).length;
  return (
    <div role="status" className="flex shrink-0 items-center gap-3 border-b border-red-200 bg-red-50 px-4 py-2 text-xs dark:border-red-900 dark:bg-red-950/40">
      <span className="h-2 w-2 shrink-0 animate-pulse rounded-full bg-red-600" />
      <span className="min-w-0 flex-1 truncate">You are live, {watching} watching{knocks && knocks.length > 0 && <strong className="text-red-600 dark:text-red-400">, {knocks.length} {knocks.length === 1 ? 'asks' : 'ask'} to come in</strong>}{hands > 0 && <strong className="text-red-600 dark:text-red-400">, {hands} {hands === 1 ? 'asks' : 'ask'} to come on the screen</strong>}</span>
      {onShow && <button type="button" onClick={() => onShow(onAir.event)} className="text-accent hover:underline">Show it</button>}
      <TellButton />
      <EndButton />
    </div>
  );
}
