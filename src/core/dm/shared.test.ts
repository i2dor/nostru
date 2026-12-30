import { describe, expect, it } from 'vitest';
import { nip19 } from 'nostr-tools';
import { quoteOf, withQuote } from '../events/quote';
import { previewOf, readShared } from './shared';

const author = 'a'.repeat(64);
const id = 'b'.repeat(64);
// From the BOLT11 text
const INVOICE = 'lnbc2500u1pvjluezpp5qqqsyqcyq5rqwzqfqqqsyqcyq5rqwzqfqqqsyqcyq5rqwzqfqypqdq5xysxxatsyp3k7enxv4jsxqzpuaztrnwngzn3kdzw5hydlzf03qdgm2hdq27cqv3agm2awhz5se903vruatfhq77w3ls4evs3ch9zw97j25emudupq63nyw24cg27h2rspfj9srp';
const note = { id, pubkey: author, kind: 1, tags: [] };

describe('posts in private messages', () => {
  it('reads back what Nostru sends', () => {
    expect(readShared(withQuote('look at this', quoteOf(note)))).toEqual({ words: 'look at this', items: [{ type: 'event', id, author }] });
    const article = { ...note, kind: 30023, tags: [['d', 'my-text']] };
    expect(readShared(withQuote('', quoteOf(article)))).toEqual({ words: '', items: [{ type: 'address', identifier: 'my-text', pubkey: author, kind: 30023 }] });
  });

  it('knows a code without nostr: in front', () => {
    expect(readShared(`${nip19.noteEncode(id)} nice`)).toEqual({ words: 'nice', items: [{ type: 'event', id }] });
  });

  it('leaves websites, people and broken codes as they are', () => {
    for (const text of [`https://njump.me/${nip19.noteEncode(id)}`, `nostr:${nip19.npubEncode(author)} hi`, 'nostr:note1abc', ' two\nlines ']) {
      expect(readShared(text)).toEqual({ words: text, items: [] });
    }
  });

  it('knows pictures and GIFs by their address', () => {
    expect(readShared('haha https://files.test/a/b.gif?x=1')).toEqual({ words: 'haha', items: [{ type: 'picture', url: 'https://files.test/a/b.gif?x=1' }] });
    expect(previewOf({ content: 'https://files.test/b.GIF' })).toBe('Sent a GIF');
    expect(previewOf({ content: 'https://files.test/b.png' })).toBe('Sent a picture');
    expect(previewOf({ content: 'https://files.test/b.png https://files.test/c.png' })).toBe('Sent 2 posts or pictures');
    for (const text of ['http://files.test/b.gif', 'https://site.test/b.gif/page', 'see:https://files.test/b.gif']) expect(readShared(text).items).toEqual([]);
  });

  it('knows a Lightning invoice, and leaves one with a mistake in the text', () => {
    expect(readShared(`for lunch lightning:${INVOICE}`)).toEqual({ words: 'for lunch', items: [{ type: 'invoice', code: INVOICE }] });
    expect(previewOf({ content: INVOICE })).toBe('Sent a Lightning invoice');
    expect(readShared(`${INVOICE.slice(0, -1)}q`).items).toEqual([]);
  });

  it('has a line for the list of conversations', () => {
    expect(previewOf({ content: quoteOf(note).link })).toBe('Sent a post');
    expect(previewOf({ content: withQuote('so true', quoteOf(note)) })).toBe('so true');
    expect(previewOf({ content: 'hello' })).toBe('hello');
    expect(previewOf({ content: '', file: { type: 'video/mp4', urls: [], key: '', nonce: '' } })).toBe('Sent a video');
  });
});
