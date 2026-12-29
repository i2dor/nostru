import { useState, useCallback, useEffect, useMemo } from 'react';
import { IconSend } from '@tabler/icons-react';
import { type NDKEvent, type NDKSubscription } from '@nostr-dev-kit/ndk';
import { useNDK } from '../../core/ndk';
import { publishReply } from '../../core/events/publish';
import { COMMENT_KIND } from '../../core/events/nip22';
import { NoteCard } from '../components/NoteCard';
import { useFeed } from '../feed/hooks';
import { withPictures } from '../../core/media/blossom';
import { useAccount } from '../context/AccountContext';
import { AttachButton, PictureTray } from '../media/PictureTray';
import { takesPictures, usePictures } from '../media/usePictures';

function Spinner() {
  return (
    <div className="flex justify-center py-8">
      <div className="w-5 h-5 rounded-full border-2 border-accent border-t-transparent animate-spin" />
    </div>
  );
}

function ThreadConnector() {
  return (
    <div className="px-4">
      <div className="ml-[33px] w-0.5 h-3 bg-zinc-200 dark:bg-zinc-700" />
    </div>
  );
}

export function ThreadView({ event }: { event: NDKEvent }) {
  const { ndk } = useNDK();
  const [replyContent, setReplyContent] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const { session } = useAccount();
  const pictures = usePictures(session.status === 'unlocked' ? session.account.pubkey : null, false);
  const [parentChain, setParentChain] = useState<NDKEvent[]>([]);
  const [chainLoading, setChainLoading] = useState(false);

  // Stable string key so the effect only re-runs when the actual IDs change
  const parentIdsKey = useMemo(() => {
    const ids = event.tags
      .filter(t => t[0] === 'e' && t[1] && t[1] !== event.id)
      .map(t => t[1]);
    return [...new Set(ids)].join(',');
  }, [event.id, event.tags]);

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

  const { events: replies, eose } = useFeed(
    { kinds: [1, COMMENT_KIND] as number[], '#e': [event.id], limit: 100 },
    !!ndk,
  );

  const handleReply = useCallback(async () => {
    if (!ndk || (!replyContent.trim() && pictures.count === 0) || !pictures.ready || busy) return;
    setError('');
    setBusy(true);
    try {
      const { urls, tags, failed, descriptions } = await pictures.upload();
      await publishReply(ndk, event, withPictures(replyContent, urls, descriptions), tags);
      setReplyContent('');
      pictures.clear();
      if (failed.length) setError(`Posted. Not every server has the pictures: ${failed.join(', ')}.`);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to publish');
    } finally {
      setBusy(false);
    }
  }, [ndk, replyContent, busy, event, pictures]);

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
        <NoteCard event={event} showDeleted />
      </div>

      <div className="border-b border-zinc-100 dark:border-zinc-800 p-3 space-y-2 bg-zinc-50 dark:bg-zinc-900/50">
        <textarea
          value={replyContent}
          onChange={e => setReplyContent(e.target.value)}
          onKeyDown={e => { if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') handleReply(); }}
          {...takesPictures(pictures.add)}
          placeholder="Reply..."
          rows={3}
          className="w-full text-sm bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-700 rounded-lg px-3 py-2 outline-none resize-none placeholder:text-zinc-400 leading-relaxed"
        />
        <PictureTray pictures={pictures} busy={busy} />
        {error && <p className="text-xs text-red-500">{error}</p>}
        <div className="flex items-center justify-between">
          <AttachButton pictures={pictures} disabled={busy} />
          <button
            onClick={handleReply}
            disabled={busy || (!replyContent.trim() && pictures.count === 0) || !pictures.ready || !ndk}
            className="flex items-center gap-1.5 px-3 py-1.5 text-xs bg-accent text-white rounded-lg hover:bg-accent/90 disabled:opacity-50 transition-colors font-medium"
          >
            <IconSend size={13} />
            {busy ? 'Posting...' : 'Reply'}
          </button>
        </div>
      </div>

      <div>
        {!eose && replies.length === 0 && <Spinner />}
        {replies.map(r => <NoteCard key={r.id} event={r} />)}
        {eose && replies.length === 0 && (
          <p className="text-center text-zinc-400 text-sm py-8">No replies yet.</p>
        )}
      </div>
    </div>
  );
}
