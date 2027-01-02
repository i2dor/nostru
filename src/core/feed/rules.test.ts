import { describe, it, expect } from 'vitest';
import { hiddenBy, NO_RULES, readRules, readWord, sortOf, wordTest, type Judged } from './rules';

const ME = 'a'.repeat(64);
const ANA = 'b'.repeat(64);
const BOB = 'c'.repeat(64);
const id = 'd'.repeat(64);
const post = (content: string, tags: string[][] = [], more: Partial<Judged> = {}): Judged => ({ id, pubkey: ANA, kind: 1, content, tags, ...more });
const has = (word: string, content: string, tags: string[][] = []) => wordTest([readWord(word)])(post(content, tags));
const nobody = () => false;

describe('readWord', () => {
  it('keeps a word, a phrase or one hashtag, in small letters', () => {
    expect(readWord('  Big   News ')).toBe('big news');
    expect(readWord('##Bitcoin now')).toBe('#bitcoin');
    expect(['', '  ', '*', '#', '...', '# *'].map(readWord)).toEqual(['', '', '', '', '', '']);
  });
});

describe('wordTest', () => {
  it('finds whole words only', () => {
    expect(has('war', 'The War is over.')).toBe(true);
    expect(has('war', 'A warm day, a software update')).toBe(false);
    expect(has('politic*', 'Numai politică azi')).toBe(true);
    expect(has('big news', 'some BIG\nnews here')).toBe(true);
  });

  it('does not mind accents, in the list or in the post', () => {
    expect(has('stiri', 'Ultimele știri')).toBe(true);
    expect(has('știri', 'ultimele stiri')).toBe(true);
  });

  it('finds words in hashtags, titles and warnings', () => {
    expect(has('cats', 'look', [['t', 'Cats']])).toBe(true);
    expect(has('cats', 'look #cats')).toBe(true);
    expect(has('cats', '', [['title', 'About cats']])).toBe(true);
    expect(has('cats', 'which?', [['option', 'x1', 'Cats']])).toBe(true); // an answer of a poll
    expect(has('cats', 'look', [['p', 'cats']])).toBe(false);
  });

  it('a hashtag hides only the hashtag', () => {
    expect(has('#cats', 'I like cats')).toBe(false);
    expect(has('#cats', 'I like #cats!')).toBe(true);
    expect(has('#cats', 'I like #catsitting')).toBe(false);
    expect(has('#cat*', 'I like #catsitting')).toBe(true);
    expect(has('#cats', 'x', [['t', 'cats']])).toBe(true);
    expect(has('#cats', 'https://a.test/page#cats')).toBe(false);
  });

  it('takes signs as they are written', () => {
    expect(has('c++', 'I write C++ all day')).toBe(true);
    expect(has('$doge', 'buy $DOGE now')).toBe(true);
    expect(has('(a|b)', 'a')).toBe(false);
    expect(has('🚀', 'to the moon🚀🚀')).toBe(true);
    expect(has('x.com', 'see https://x.com/a')).toBe(true);
    expect(has('x.com', 'xacom')).toBe(false);
  });

  it('works where words are not set apart', () => {
    expect(has('東京', '私は東京に住んでいます')).toBe(true);
  });

  it('does not look inside mentions of people', () => {
    expect(has('nostr', 'hello nostr:npub1abc')).toBe(false);
  });

  it('finds nothing with an empty list', () => {
    expect(wordTest([])(post('anything'))).toBe(false);
  });
});

describe('sortOf', () => {
  it('tells the kinds of posts apart', () => {
    expect(sortOf(post('hi'))).toBe('posts');
    expect(sortOf(post('see https://a.test/1.jpg'))).toBe('media');
    expect(sortOf(post('', [], { kind: 20 }))).toBe('media');
    expect(sortOf(post('yes https://a.test/1.jpg', [['e', 'e'.repeat(64), '', 'reply']]))).toBe('answers');
    expect(sortOf(post('', [], { kind: 6 }))).toBe('reposts');
    expect(sortOf(post('', [], { kind: 1068 }))).toBe('polls');
    expect(sortOf(post('', [], { kind: 9802 }))).toBe('highlights');
    expect(sortOf(post('', [], { kind: 30023 }))).toBe('articles');
  });
});

describe('hiddenBy', () => {
  it('leaves out a post that is dated ahead, which would stay on top', () => {
    const hides = hiddenBy(NO_RULES, ME, () => false, false);
    const at = (created_at: number, pubkey = ANA) => hides({ pubkey, kind: 1, content: 'hi', tags: [], created_at });
    const now = Math.floor(Date.now() / 1000);
    expect([at(now), at(now + 300), at(now + 3600), at(now + 3600, ME)]).toEqual([false, false, true, false]);
  });

  const rules = { ...NO_RULES, words: ['cats'], off: ['answers' as const] };
  const repost = (inside: Partial<Judged>, by = BOB): Judged => ({ id, pubkey: by, kind: 6, tags: [], content: JSON.stringify({ ...post('about cats'), ...inside }) });

  it('hides by words, and never what the user wrote', () => {
    const hides = hiddenBy(rules, ME, nobody, true);
    expect(hides(post('about cats'))).toBe(true);
    expect(hides(post('about dogs'))).toBe(false);
    expect(hides(post('about cats', [], { pubkey: ME }))).toBe(false);
  });

  it('looks inside a repost', () => {
    const hides = hiddenBy(rules, ME, pk => pk === ANA, true);
    expect(hides(repost({}))).toBe(true);
    expect(hides(repost({ content: 'dogs' }))).toBe(true); // written by someone who is muted
    expect(hides(repost({ content: 'dogs', pubkey: BOB }))).toBe(false);
    expect(hides(repost({ pubkey: ME }))).toBe(false);
    expect(hides(repost({}, ME))).toBe(false);
    expect(hides({ ...repost({}), content: '' })).toBe(false); // the card learns it once the post is there
    expect(hides({ ...repost({}), content: 'null' })).toBe(false);
    for (const tags of [[['t', 5]], [[]], [['t', null]], [[{}, 'x']]]) { // nobody signed for what is inside
      expect(hiddenBy({ ...NO_RULES, words: ['cats'], sensitive: 'hide' }, ME, nobody, true)(repost({ content: 'dogs', pubkey: BOB, tags: tags as never }))).toBe(false);
    }
  });

  it('leaves out kinds of posts only where they are switched off', () => {
    const answer = post('yes', [['e', 'e'.repeat(64), '', 'reply']]);
    expect(hiddenBy(rules, ME, nobody, true)(answer)).toBe(true);
    expect(hiddenBy(rules, ME, nobody, false)(answer)).toBe(false);
  });

  it('leaves out sensitive posts only when asked', () => {
    const marked = post('x', [['content-warning', '']]);
    expect(hiddenBy(NO_RULES, ME, nobody, true)(marked)).toBe(false);
    expect(hiddenBy({ ...NO_RULES, sensitive: 'show' }, ME, nobody, true)(marked)).toBe(false);
    expect(hiddenBy({ ...NO_RULES, sensitive: 'hide' }, ME, nobody, true)(marked)).toBe(true);
    expect(hiddenBy({ ...NO_RULES, sensitive: 'hide' }, ME, nobody, true)(post('look #NSFW'))).toBe(true);
  });
});

describe('readRules', () => {
  it('takes only what it knows', () => {
    expect(readRules(undefined)).toEqual(NO_RULES);
    expect(readRules({ sensitive: 'maybe', words: ['Cats', 'cats', 5, '*'], off: ['answers', 'x'], more: 1 }))
      .toEqual({ sensitive: 'cover', words: ['cats'], off: ['answers'] });
  });
});
