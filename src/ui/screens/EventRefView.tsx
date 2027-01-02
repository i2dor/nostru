import { useEffect, useState } from 'react';
import type { NDKEvent } from '@nostr-dev-kit/ndk';
import { useNDK } from '../../core/ndk';
import { findPost, type Wanted } from '../../core/events/find';
import { LIVE_KIND } from '../../core/events/live';
import { LiveView } from '../live/LiveView';
import { ArticleView } from './ArticleView';
import { ThreadView } from './ThreadView';

// A post that is only known by its id or, for articles and lives, by its address
export function EventRefView({ eventId, author, address, relays }: { eventId?: string; author?: string; relays?: string[]; address?: { kind: number; pubkey: string; identifier: string } }) {
  const { ndk } = useNDK();
  const [event, setEvent] = useState<NDKEvent | null>(null);
  const [error, setError] = useState(false);
  const wanted = JSON.stringify([eventId ? { id: eventId, author } : { kind: address?.kind, pubkey: address?.pubkey, identifier: address?.identifier }, relays ?? []]);

  useEffect(() => {
    if (!ndk) return;
    let cancelled = false;
    findPost(ndk, ...(JSON.parse(wanted) as [Wanted, string[]])).then(ev => {
      if (cancelled) return;
      if (ev) setEvent(ev);
      else setError(true);
    }).catch(() => {
      if (!cancelled) setError(true);
    });
    return () => { cancelled = true; };
  }, [ndk, wanted]);

  if (error) return (
    <div className="flex-1 flex items-center justify-center">
      <p className="text-sm text-zinc-400">Not found. Your relays do not have it, and neither do those where its link points to.</p>
    </div>
  );

  if (!event) return (
    <div className="flex-1 flex items-center justify-center">
      <div className="w-5 h-5 rounded-full border-2 border-accent border-t-transparent animate-spin" />
    </div>
  );

  if (event.kind === LIVE_KIND) return <LiveView event={event} />;
  if (event.kind === 30023) return <ArticleView event={event} />;
  return <ThreadView event={event} />;
}
