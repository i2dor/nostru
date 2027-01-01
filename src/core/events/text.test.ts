import { describe, expect, it } from 'vitest';
import { TOKENS, wordsOf } from './text';

const text = (value: string) => ({ kind: 'text', value });
const image = { kind: 'image', url: 'https://example.com/a.png' };
const tag = { kind: 'hashtag', tag: 'nostr' };
const words = (...parts: { kind: string }[]) => wordsOf(parts, p => p.kind === 'image');

describe('TOKENS', () => {
  const found = (content: string) => [...content.matchAll(TOKENS)].map(m => m[0]);

  it('finds whole hashtags in every alphabet', () => {
    expect(found('#România, #Știri! #ビットコイン #Москва_24 (#a-b) # no')).toEqual(['#România', '#Știri', '#ビットコイン', '#Москва_24', '#a-b']);
  });

  it('leaves the # of a link to the link', () => {
    expect(found('https://a.test/x#y and nostr:npub1abc.')).toEqual(['https://a.test/x#y', 'nostr:npub1abc']);
  });
});

describe('wordsOf', () => {
  it('leaves no gap where a picture stood at the end', () => {
    expect(words(text('Testing.\n\n'), image, text('\n\n'), image)).toEqual([text('Testing.')]);
  });
  it('keeps one empty line where a picture stood in the middle', () => {
    expect(words(text('One\n\n'), image, text('\n\nTwo'))).toEqual([text('One\n\nTwo')]);
    expect(words(text('see '), image, text(' here'))).toEqual([text('see  here')]);
  });
  it('keeps the empty lines that the author wrote', () => {
    expect(words(text('One\n\n\n\nTwo '), tag, text('\n\nThree'))).toEqual([text('One\n\n\n\nTwo '), tag, text('\n\nThree')]);
  });
  it('has nothing to show for a post with only a picture', () => {
    expect(words(image)).toEqual([]);
    expect(words(text('\n'), image)).toEqual([text('')]);
  });
});
