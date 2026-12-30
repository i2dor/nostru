import { nip19 } from 'nostr-tools';

export type SharedPost =
  | { type: 'event'; id: string; author?: string }
  | { type: 'address'; identifier: string; pubkey: string; kind: number };

// A post that is named on its own, not one inside the address of a website
const LINK = /(?<=^|\s)(?:nostr:)?((?:nevent|note|naddr)1[a-z0-9]+)(?=$|\s)/g;

function postIn(code: string): SharedPost | null {
  try {
    const decoded = nip19.decode(code);
    if (decoded.type === 'note') return { type: 'event', id: decoded.data };
    if (decoded.type === 'nevent') return { type: 'event', id: decoded.data.id, author: decoded.data.author };
    if (decoded.type === 'naddr') return { type: 'address', identifier: decoded.data.identifier, pubkey: decoded.data.pubkey, kind: decoded.data.kind };
  } catch { /* a code with a mistake stays in the text */ }
  return null;
}

// A private message: its own words, and the posts that came with it
export function readShared(content: string): { words: string; posts: SharedPost[] } {
  const posts: SharedPost[] = [];
  const words = content.replace(LINK, (link, code: string) => {
    const post = postIn(code);
    if (!post) return link;
    posts.push(post);
    return '';
  });
  return posts.length ? { words: words.trim(), posts } : { words: content, posts };
}

// One line for the list of conversations
export function previewOf(content: string): string {
  const { words, posts } = readShared(content);
  return words || (posts.length ? 'Sent a post' : content);
}
