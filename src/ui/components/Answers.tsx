import { useCallback, useRef, useState } from 'react';
import { IconSend } from '@tabler/icons-react';
import type { NDKEvent } from '@nostr-dev-kit/ndk';
import type { NostrEvent } from 'nostr-tools';
import { useNDK } from '../../core/ndk';
import { addressOf } from '../../core/events/deletion';
import { publishReply, publishVoiceReply } from '../../core/events/publish';
import { treeOf } from '../../core/events/tree';
import { withPictures } from '../../core/media/blossom';
import { LONGEST_POST } from '../../core/media/voice';
import { keepOnPages } from '../../core/pages/refresh';
import { getPageComments } from '../../core/store/settings';
import { useAccount } from '../context/AccountContext';
import { useAnswers, useBlocks, useMutes } from '../feed/hooks';
import { VoiceButton } from '../messages/VoiceButton';
import { WithExtras, putIn } from '../media/Extras';
import { AttachButton, PictureTray } from '../media/PictureTray';
import { addGifTo, takesPictures, usePictures } from '../media/usePictures';
import { AnswerTree } from './AnswerTree';

const SAYS = {
  reply: { button: 'Reply', none: 'No replies yet.' },
  comment: { button: 'Comment', none: 'No comments yet.' },
};

// The box for an answer, and the answers that are there. as: what they are called under this post
export function Answers({ event, as = 'reply' }: { event: NDKEvent; as?: keyof typeof SAYS }) {
  const { ndk } = useNDK();
  const [replyContent, setReplyContent] = useState('');
  const replyRef = useRef<HTMLTextAreaElement>(null);
  const [busy, setBusy] = useState(false);
  const [recording, setRecording] = useState(false);
  const [error, setError] = useState('');
  const { session } = useAccount();
  const pictures = usePictures(session.status === 'unlocked' ? session.account.pubkey : null, false);

  const { events: found, eose } = useAnswers(event.id, addressOf(event));
  const blocks = useBlocks();
  const mutes = useMutes();

  // One's own answer shows at once, also when no relay hands it back
  const [sent, setSent] = useState<NDKEvent[]>([]);
  const replies = [
    ...sent.filter(mine => mine.tags.some(t => t[0] === 'e' && t[1] === event.id) && !found.some(r => r.id === mine.id)),
    ...found,
  ].filter(answer => !blocks.has(answer.pubkey) && !mutes.has(answer.pubkey));

  const handleReply = useCallback(async () => {
    if (!ndk || (!replyContent.trim() && pictures.count === 0) || !pictures.ready || busy || recording) return;
    setError('');
    setBusy(true);
    try {
      const { urls, tags, failed, descriptions } = await pictures.upload();
      const answer = pictures.onlyVoice && !replyContent.trim() ? await publishVoiceReply(ndk, event, urls[0], tags) : await publishReply(ndk, event, withPictures(replyContent, urls, descriptions), tags);
      setSent(before => [answer, ...before]);
      if (session.status === 'unlocked' && await getPageComments()) {
        await keepOnPages(session.account.pubkey, [answer.rawEvent() as NostrEvent]).catch(() => { /* found at the next look */ });
      }
      setReplyContent('');
      pictures.clear();
      if (failed.length) setError(`Posted. Not every server has the ${pictures.onlyVoice ? 'recording' : 'pictures'}: ${failed.join(', ')}.`);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to publish');
    } finally {
      setBusy(false);
    }
  }, [ndk, replyContent, busy, recording, event, pictures, session]);

  return (
    <>
      <div className="border-b border-zinc-100 dark:border-zinc-800 p-3 space-y-2 bg-zinc-50 dark:bg-zinc-900/50">
        <textarea
          value={replyContent}
          ref={replyRef}
          onChange={e => setReplyContent(e.target.value)}
          onKeyDown={e => { if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') handleReply(); }}
          {...takesPictures(pictures.add, true)}
          placeholder={`${SAYS[as].button}...`}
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
                <VoiceButton onVoice={file => pictures.add([file])} onRecording={setRecording} disabled={busy || pictures.hasVoice} longest={LONGEST_POST} />
                {extras}
              </div>
              <button
                onClick={handleReply}
                disabled={busy || recording || (!replyContent.trim() && pictures.count === 0) || !pictures.ready || !ndk}
                className="flex items-center gap-1.5 px-3 py-1.5 text-xs bg-accent text-white rounded-lg hover:bg-accent/90 disabled:opacity-50 transition-colors font-medium"
              >
                <IconSend size={13} />
                {busy ? 'Posting...' : SAYS[as].button}
              </button>
            </div>
          )}
        </WithExtras>
      </div>

      <div>
        {!eose && replies.length === 0 && (
          <div className="flex justify-center py-8">
            <div className="w-5 h-5 rounded-full border-2 border-accent border-t-transparent animate-spin" />
          </div>
        )}
        <AnswerTree branches={treeOf(replies)} />
        {eose && replies.length === 0 && (
          <p className="text-center text-zinc-400 text-sm py-8">{SAYS[as].none}</p>
        )}
      </div>
    </>
  );
}
