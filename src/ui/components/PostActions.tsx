import { useCallback, useState } from 'react';
import type { NDKEvent } from '@nostr-dev-kit/ndk';
import { IconBolt, IconHeart, IconMessageCircle } from '@tabler/icons-react';
import { useNDK } from '../../core/ndk';
import { publishLike, publishRepost } from '../../core/events/reactions';
import { useQuote } from '../context/QuoteContext';
import { useNoteStats } from '../feed/hooks';
import { RepostButton } from './RepostButton';
import { ZapModal } from './ZapModal';

const Much = ({ n }: { n: number }) => (n === 0 ? null : <span className="text-xs tabular-nums">{n}</span>);

// What came back to a post or an article, and what the user does with it. near: a card far down the page does not ask yet
export function usePostActions(event: NDKEvent, near = true) {
  const { ndk } = useNDK();
  const stats = useNoteStats(event, near);
  const [likedNow, setLiked] = useState(false); // before a relay hands it back
  const [repostedNow, setReposted] = useState(false);
  const [liking, setLiking] = useState(false);
  const [error, setError] = useState('');
  const liked = likedNow || stats.mine.liked;
  const reposted = repostedNow || stats.mine.reposted;

  const like = useCallback(async () => {
    if (!ndk || liked || liking) return;
    setError('');
    setLiking(true); setLiked(true);
    try { await publishLike(ndk, event); } catch { setLiked(false); setError('Could not send reaction'); } finally { setLiking(false); }
  }, [ndk, liked, liking, event]);

  const repost = useCallback(async () => {
    if (!ndk || reposted) return;
    setError('');
    setReposted(true);
    try { await publishRepost(ndk, event); } catch { setReposted(false); setError('Could not repost'); }
  }, [ndk, reposted, event]);

  return {
    event, stats, liked, reposted, like, repost, error,
    clearError: () => setError(''),
    likes: stats.likes + (likedNow && !stats.mine.liked ? 1 : 0),
    reposts: stats.reposts + (repostedNow && !stats.mine.reposted ? 1 : 0),
  };
}

// Answer, repost, like and zap, in this order everywhere. word: what an answer is called here
export function PostActions({ actions, onAnswers, word = 'Reply' }: { actions: ReturnType<typeof usePostActions>; onAnswers: () => void; word?: string }) {
  const { event, stats, liked, reposted, like, repost, likes, reposts } = actions;
  const quote = useQuote();
  const [zapping, setZapping] = useState(false);
  const many = word === 'Reply' ? ['answer', 'answers'] : ['comment', 'comments'];
  return (
    <>
      <button onClick={e => { e.stopPropagation(); onAnswers(); }}
        title={stats.answers > 0 ? `Open the ${stats.answers === 1 ? many[0] : `${stats.answers.toLocaleString()} ${many[1]}`}` : word}
        className={`flex items-center gap-1.5 transition-colors ${stats.mine.answered ? 'text-accent' : 'text-zinc-400 hover:text-accent'}`} aria-label={word}>
        <IconMessageCircle size={15} /><Much n={stats.answers} />
      </button>
      <RepostButton count={reposts} reposted={reposted} onRepost={() => void repost()} onQuote={quote && (() => quote(event))} />
      <button onClick={e => { e.stopPropagation(); void like(); }}
        className={`flex items-center gap-1.5 transition-colors ${liked ? 'text-red-500' : 'text-zinc-400 hover:text-red-500'}`} aria-label="Like">
        <IconHeart size={15} fill={liked ? 'currentColor' : 'none'} /><Much n={likes} />
      </button>
      <button onClick={e => { e.stopPropagation(); setZapping(true); }}
        className={`flex items-center gap-1.5 transition-colors ${stats.mine.zapped ? 'text-zap' : 'text-zinc-400 hover:text-zap'}`} aria-label="Zap">
        <IconBolt size={15} fill={stats.mine.zapped ? 'currentColor' : 'none'} /><Much n={stats.zaps} />
      </button>
      {zapping && <span className="contents" onClick={e => e.stopPropagation()}><ZapModal event={event} onClose={() => setZapping(false)} /></span>}
    </>
  );
}
