import { useState } from 'react';
import type { NDKEvent } from '@nostr-dev-kit/ndk';
import { addressOf } from '../../core/events/deletion';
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

// On every screen of the tab that is live, but not where the live itself is open
export function StudioBar({ on, onShow }: { on?: { view: string; event?: NDKEvent }; onShow?: (event: NDKEvent) => void }) {
  const { onAir, viewers } = useStudio();
  if (!onAir || (on?.view === 'live' && on.event && addressOf(on.event) === onAir.address)) return null;
  const watching = viewers.filter(v => v.watching).length;
  return (
    <div role="status" className="flex shrink-0 items-center gap-3 border-b border-red-200 bg-red-50 px-4 py-2 text-xs dark:border-red-900 dark:bg-red-950/40">
      <span className="h-2 w-2 shrink-0 animate-pulse rounded-full bg-red-600" />
      <span className="min-w-0 flex-1 truncate">You are live, {watching} watching</span>
      {onShow && <button type="button" onClick={() => onShow(onAir.event)} className="text-accent hover:underline">Show it</button>}
      <EndButton />
    </div>
  );
}
