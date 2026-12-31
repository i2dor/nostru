import { nip19 } from 'nostr-tools';
import { addressOf } from './deletion';
import { readLive } from './live';

type Post = { id: string; pubkey: string; kind?: number; created_at?: number; tags: string[][] };

export interface Quote {
  link: string; // goes at the end of the new post, where every app looks for it
  tags: string[][];
}

// NIP-18: the post is named in the text and in a q tag. Its author gets a p tag, and so hears about it.
export function quoteOf(post: Post): Quote {
  const address = addressOf(post);
  // A live is often signed by the service that carries it: who should hear about it is the host
  const live = readLive(post);
  const p = ['p', live?.host ?? post.pubkey];
  if (address) {
    const identifier = address.split(':').slice(2).join(':');
    try {
      return { link: `nostr:${nip19.naddrEncode({ identifier, pubkey: post.pubkey, kind: post.kind ?? 1, ...(live?.relays.length ? { relays: live.relays.slice(0, 2) } : {}) })}`, tags: [['q', address], p] };
    } catch { /* a name too long for a link: the post itself is quoted */ }
  }
  return {
    link: `nostr:${nip19.neventEncode({ id: post.id, author: post.pubkey, kind: post.kind ?? 1 })}`,
    tags: [['q', post.id, '', post.pubkey], p],
  };
}

export const withQuote = (text: string, quote: Quote) => `${text.trim()}\n\n${quote.link}`.trim();

// Someone wrote about a post of this account
export function quotes(post: { tags: string[][] }, pubkey: string): boolean {
  return post.tags.some(t => t[0] === 'q' && (t[3] === pubkey || t[1]?.split(':')[1] === pubkey));
}
