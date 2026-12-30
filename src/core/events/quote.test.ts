import { describe, expect, it } from 'vitest';
import { nip19 } from 'nostr-tools';
import { quoteOf, quotes, withQuote } from './quote';

const author = 'a'.repeat(64);
const note = { id: 'b'.repeat(64), pubkey: author, kind: 1, tags: [] };

describe('quoteOf', () => {
  it('names a note by its ID, and its author', () => {
    const quote = quoteOf(note);
    expect(quote.tags).toEqual([['q', note.id, '', author], ['p', author]]);
    expect(nip19.decode(quote.link.slice('nostr:'.length))).toMatchObject({ type: 'nevent', data: { id: note.id, author, kind: 1 } });
  });

  it('names a post that can change by its address', () => {
    const quote = quoteOf({ ...note, kind: 34235, tags: [['d', 'a:b']] });
    expect(quote.tags).toEqual([['q', `34235:${author}:a:b`], ['p', author]]);
    expect(nip19.decode(quote.link.slice('nostr:'.length))).toMatchObject({ type: 'naddr', data: { identifier: 'a:b', pubkey: author, kind: 34235 } });
  });

  it('puts the link under the text', () => {
    const quote = quoteOf(note);
    expect(withQuote('so true \n', quote)).toBe(`so true\n\n${quote.link}`);
  });
});

describe('quotes', () => {
  it('knows whose post is quoted', () => {
    expect(quotes({ tags: quoteOf(note).tags }, author)).toBe(true);
    expect(quotes({ tags: quoteOf({ ...note, kind: 34235, tags: [['d', 'x']] }).tags }, author)).toBe(true);
    expect(quotes({ tags: quoteOf(note).tags }, 'c'.repeat(64))).toBe(false);
    expect(quotes({ tags: [['p', author]] }, author)).toBe(false);
  });
});
