import { useState, useCallback, useEffect, useMemo, useRef } from 'react';
import { IconSend } from '@tabler/icons-react';
import { type NDKEvent, type NDKSubscription } from '@nostr-dev-kit/ndk';
import { useNDK } from '../../core/ndk';
import { publishReply } from '../../core/events/publish';
import { answeredIds, treeOf } from '../../core/events/tree';
import type { NostrEvent } from 'nostr-tools';
import { keepOnPages } from '../../core/pages/refresh';
import { getPageComments } from '../../core/store/settings';
import { AnswerTree } from '../components/AnswerTree';
import { NoteCard } from '../components/NoteCard';
import { useAnswers, useBlocks, useMutes } from '../feed/hooks';
import { withPictures } from '../../core/media/blossom';
import { useAccount } from '../context/AccountContext';
import { WithExtras, putIn } from '../media/Extras';
import { AttachButton, PictureTray } from '../media/PictureTray';
import { addGifTo, takesPictures, usePictures } from '../media/usePictures';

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
  const replyRef = useRef<HTMLTextAreaElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const { session } = useAccount();
  const pictures = usePictures(session.status === 'unlocked' ? session.account.pubkey : null, false);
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

  const { events: found, eose } = useAnswers(event.id);
  const blocks = useBlocks();
  const mutes = useMutes();

  // One's own answer shows at once, also when no relay hands it back
  const [sent, setSent] = useState<NDKEvent[]>([]);
  const replies = [
    ...sent.filter(mine => mine.tags.some(t => t[0] === 'e' && t[1] === event.id) && !found.some(r => r.id === mine.id)),
    ...found,
  ].filter(answer => !blocks.has(answer.pubkey) && !mutes.has(answer.pubkey));

  const handleReply = useCallback(async () => {
    if (!ndk || (!replyContent.trim() && pictures.count === 0) || !pictures.ready || busy) return;
    setError('');
    setBusy(true);
    try {
      const { urls, tags, failed, descriptions } = await pictures.upload();
      const answer = await publishReply(ndk, event, withPictures(replyContent, urls, descriptions), tags);
      setSent(before => [answer, ...before]);
      if (session.status === 'unlocked' && await getPageComments()) {
        await keepOnPages(session.account.pubkey, [answer.rawEvent() as NostrEvent]).catch(() => { /* found at the next look */ });
      }
      setReplyContent('');
      pictures.clear();
      if (failed.length) setError(`Posted. Not every server has the pictures: ${failed.join(', ')}.`);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to publish');
    } finally {
      setBusy(false);
    }
  }, [ndk, replyContent, busy, event, pictures, session]);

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

      <div className="border-b border-zinc-100 dark:border-zinc-800 p-3 space-y-2 bg-zinc-50 dark:bg-zinc-900/50">
        <textarea
          value={replyContent}
          ref={replyRef}
          onChange={e => setReplyContent(e.target.value)}
          onKeyDown={e => { if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') handleReply(); }}
          {...takesPictures(pictures.add, true)}
          placeholder="Reply..."
          rows={3}
          className="w-full text-sm bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-700 rounded-lg px-3 py-2 outline-none resize-none placeholder:text-zinc-400 leading-relaxed"
        />
        <PictureTray pictures={pictures} busy={busy} />
        {error && <p className="text-xs text-red-500">{error}</p>}
        <WithExtras onGif={gif => { setError(''); void addGifTo(pictures.add, gif).catch((e: Error) => setError(e.message)); }}
          onEmoji={emoji => putIn(replyRef.current, replyContent, emoji, setReplyContent)} disabled={busy}>
          {extras => (
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <AttachButton pictures={pictures} disabled={busy} />
                {extras}
              </div>
              <button
                onClick={handleReply}
                disabled={busy || (!replyContent.trim() && pictures.count === 0) || !pictures.ready || !ndk}
                className="flex items-center gap-1.5 px-3 py-1.5 text-xs bg-accent text-white rounded-lg hover:bg-accent/90 disabled:opacity-50 transition-colors font-medium"
              >
                <IconSend size={13} />
                {busy ? 'Posting...' : 'Reply'}
              </button>
            </div>
          )}
        </WithExtras>
      </div>

      <div>
        {!eose && replies.length === 0 && <Spinner />}
        <AnswerTree branches={treeOf(replies)} />
        {eose && replies.length === 0 && (
          <p className="text-center text-zinc-400 text-sm py-8">No replies yet.</p>
        )}
      </div>
    </div>
  );
}
