import { describe, expect, it } from 'vitest';
import { nip19 } from 'nostr-tools';
import { quoteOf, withQuote } from '../events/quote';
import { previewOf, readShared } from './shared';

const author = 'a'.repeat(64);
const id = 'b'.repeat(64);
const note = { id, pubkey: author, kind: 1, tags: [] };

describe('posts in private messages', () => {
  it('reads back what Nostru sends', () => {
    expect(readShared(withQuote('look at this', quoteOf(note)))).toEqual({ words: 'look at this', posts: [{ type: 'event', id, author }] });
    const article = { ...note, kind: 30023, tags: [['d', 'my-text']] };
    expect(readShared(withQuote('', quoteOf(article)))).toEqual({ words: '', posts: [{ type: 'address', identifier: 'my-text', pubkey: author, kind: 30023 }] });
  });

  it('knows a code without nostr: in front', () => {
    expect(readShared(`${nip19.noteEncode(id)} nice`)).toEqual({ words: 'nice', posts: [{ type: 'event', id }] });
  });

  it('leaves websites, people and broken codes as they are', () => {
    for (const text of [`https://njump.me/${nip19.noteEncode(id)}`, `nostr:${nip19.npubEncode(author)} hi`, 'nostr:note1abc', ' two\nlines ']) {
      expect(readShared(text)).toEqual({ words: text, posts: [] });
    }
  });

  it('has a line for the list of conversations', () => {
    expect(previewOf(quoteOf(note).link)).toBe('Sent a post');
    expect(previewOf(withQuote('so true', quoteOf(note)))).toBe('so true');
    expect(previewOf('hello')).toBe('hello');
  });
});
