import { useContext, useEffect, useState, type ReactNode } from 'react';
import { NDKEvent } from '@nostr-dev-kit/ndk';
import { verifyEvent } from 'nostr-tools';
import { IconRepeat } from '@tabler/icons-react';
import { useNDK } from '../../core/ndk';
import { Guard } from '../components/Guard';
import { NoteCard } from '../components/NoteCard';
import { ArticleCard } from '../components/ArticleCard';
import { useAccount } from '../context/AccountContext';
import { useProfile } from './hooks';
import { HidesContext } from './rules';
import { encodePubkey, truncateNpub } from '../../core/keys';
import { LiveCard } from '../live/LiveCard';
import { LIVE_KIND } from '../../core/events/live';
import { SHOWN_KINDS } from '../../core/events/media';

export function Spinner() {
  return (
    <div className="flex justify-center py-8">
      <div className="w-5 h-5 rounded-full border-2 border-accent border-t-transparent animate-spin" />
    </div>
  );
}

export function EmptyState({ text }: { text: string }) {
  return <p className="text-center text-zinc-400 text-sm py-12">{text}</p>;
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
  const { session } = useAccount();
  const hides = useContext(HidesContext);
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
  const mine = session.status === 'unlocked' && session.account.pubkey === event.pubkey;
  if (!mine && originalEvent && hides?.(originalEvent)) return null;

  return (
    <div className="border-b border-zinc-200 dark:border-zinc-800">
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

// Whatever a post holds, it can only take itself away. NoteCard sees to that by itself.
export function EventCard({ event }: { event: NDKEvent }) {
  const guarded = (card: ReactNode) => <Guard small what="This post" again={event.id}>{card}</Guard>;
  if (event.kind === 6 || event.kind === 16) return guarded(<RepostCard event={event} />);
  if (event.kind === 30023) return guarded(<ArticleCard event={event} />);
  if (event.kind === LIVE_KIND) return guarded(<LiveCard event={event} />);
  return <NoteCard event={event} />;
}
