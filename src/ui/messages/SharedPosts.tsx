import { useState } from 'react';
import type { SharedPost } from '../../core/dm/shared';
import { EmbeddedAddress, EmbeddedNote } from '../components/NoteCard';

// The posts that came with a private message. Pictures tell their server who looks at them, so what a stranger sent waits for a click.
export function SharedPosts({ posts, trusted }: { posts: SharedPost[]; trusted: boolean }) {
  const [shown, setShown] = useState(false);
  if (!trusted && !shown) {
    return (
      <p className="rounded-xl border border-zinc-200 dark:border-zinc-700 px-3 py-2 text-xs text-zinc-500">
        {posts.length === 1 ? 'A post came with this message.' : `${posts.length} posts came with this message.`}{' '}
        <button type="button" onClick={() => setShown(true)} className="text-accent hover:underline">Show</button>
      </p>
    );
  }
  return (
    <>
      {posts.map((post, i) => post.type === 'event'
        ? <EmbeddedNote key={i} eventId={post.id} author={post.author} />
        : <EmbeddedAddress key={i} identifier={post.identifier} pubkey={post.pubkey} ndkKind={post.kind} />)}
    </>
  );
}
