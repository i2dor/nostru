import { useState, useEffect, useMemo } from 'react';
import { type NDKEvent, type NDKSubscription } from '@nostr-dev-kit/ndk';
import { useNDK } from '../../core/ndk';
import { answeredIds } from '../../core/events/tree';
import { Answers } from '../components/Answers';
import { NoteCard } from '../components/NoteCard';

function ThreadConnector() {
  return (
    <div className="px-4">
      <div className="ml-[33px] w-0.5 h-3 bg-zinc-200 dark:bg-zinc-700" />
    </div>
  );
}

export function ThreadView({ event }: { event: NDKEvent }) {
  const { ndk } = useNDK();
  const [parentChain, setParentChain] = useState<NDKEvent[]>([]);
  const [chainLoading, setChainLoading] = useState(false);

  // Stable string key so the effect only re-runs when the actual IDs change
  const parentIdsKey = useMemo(() => answeredIds(event).join(','), [event]);

  useEffect(() => {
    if (!ndk || !parentIdsKey) return;

    const ids = parentIdsKey.split(',');
    let stopped = false;
    let sub: NDKSubscription | null = null;
    let timer: ReturnType<typeof setTimeout> | null = null;
    const found = new Map<string, NDKEvent>();

    setChainLoading(true);
    setParentChain([]);

    const finish = () => {
      if (stopped) return;
      stopped = true;
      if (timer !== null) clearTimeout(timer);
      sub?.stop();
      const chain = Array.from(found.values())
        .sort((a, b) => (a.created_at ?? 0) - (b.created_at ?? 0));
      setParentChain(chain);
      setChainLoading(false);
    };

    timer = setTimeout(finish, 5000);
    sub = ndk.subscribe({ ids }, { closeOnEose: true });
    sub.on('event', (ev: NDKEvent) => {
      found.set(ev.id, ev);
      if (found.size >= ids.length) finish();
    });
    sub.on('eose', finish);

    return () => {
      stopped = true;
      if (timer !== null) clearTimeout(timer);
      sub?.stop();
    };
  }, [ndk, event.id, parentIdsKey]);

  return (
    <div className="h-full overflow-y-auto">
      {!!parentIdsKey && chainLoading && (
        <div className="flex justify-center py-4">
          <div className="w-4 h-4 rounded-full border-2 border-accent border-t-transparent animate-spin" />
        </div>
      )}

      {parentChain.map((ancestor, i) => (
        <div key={ancestor.id}>
          <NoteCard event={ancestor} showDeleted />
          {i < parentChain.length - 1 && <ThreadConnector />}
        </div>
      ))}

      {parentChain.length > 0 && <ThreadConnector />}

      <div className="border-l-2 border-accent/30">
        <NoteCard event={event} showDeleted opened />
      </div>

      <Answers event={event} />
    </div>
  );
}
