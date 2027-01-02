import { quotes } from '../events/quote';

interface Post { id: string; pubkey: string; kind: number; content: string; tags: string[][] }
export interface Popup { id: string; title: string; message: string }

const MAX_AT_ONCE = 3;

function titleOf(post: Post, me: string): string {
  if (post.kind === 7) return 'New reaction';
  if (post.kind === 6 || post.kind === 16) return 'New repost';
  if (post.kind === 1111 || post.kind === 1244) return 'New comment';
  if (post.kind === 9735) return 'New zap';
  return quotes(post, me) ? 'Someone quoted you' : 'New answer or mention';
}

function messageOf(post: Post): string {
  const text = post.content.trim();
  if (post.kind === 1222 || post.kind === 1244) return 'A voice message';
  if (post.kind === 9735) return 'Someone zapped you';
  if (post.kind === 6 || post.kind === 16) return `From ${post.pubkey.slice(0, 8)}...`;
  if (post.kind === 7) return `${text || '+'} from ${post.pubkey.slice(0, 8)}...`;
  return text.slice(0, 120) || 'View note';
}

// What Chrome shows on the screen. After a night without the browser one message says it all.
export function popupsFor(posts: Post[], messages: number, me: string, now: number): Popup[] {
  const out: Popup[] = [];
  if (messages > 0) {
    out.push({
      id: `dm-${now}`,
      title: messages === 1 ? 'New message' : 'New messages',
      message: messages === 1 ? 'You have a new private message' : `You have ${messages} new private messages`,
    });
  }
  if (posts.length > MAX_AT_ONCE) {
    out.push({ id: `many-${now}`, title: `${posts.length} new notifications`, message: 'Open Nostru to see them' });
  } else {
    out.push(...posts.map(post => ({ id: post.id, title: titleOf(post, me), message: messageOf(post) })));
  }
  return out;
}
