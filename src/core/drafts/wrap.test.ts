import { describe, expect, it } from 'vitest';
import type { ArticleDraft } from '../store/articles';
import type { Draft } from '../store/drafts';
import { innerOf, markOf, readInner, withOwnPictures, type Shared } from './wrap';

const picture = { name: 'cat.jpg', alt: 'a cat', type: 'image/jpeg', width: 3, height: 4, hash: 'c'.repeat(64), key: 'secret key', nonce: 'secret nonce' };
const quote = { id: 'a'.repeat(64), pubkey: 'b'.repeat(64), kind: 1, created_at: 5, tags: [['t', 'x']], content: 'their words', sig: 'd'.repeat(128) };
const draft = (more: Partial<Draft> = {}): Draft => ({ id: 'one', at: 100, text: 'my words', pictures: [], source: null, ...more });
const article = (more: Partial<ArticleDraft> = {}): ArticleDraft => ({ id: 'two', at: 100, title: 'Title', summary: '', image: '', topics: 'Bitcoin, open source', text: '# words', ...more });
const there = (shared: Shared, id = 'one') => readInner(JSON.stringify(innerOf(shared)), id)!;

describe('a draft on relays', () => {
  it('comes back as it was, and with the same mark', () => {
    for (const post of [
      draft(), draft({ quote }), draft({ text: '', pictures: [picture] }),
      draft({ poll: { answers: ['yes', '', 'no'], multiple: true, lasts: null } }), draft({ source: 'https://a.example.com/' }),
      draft({ clip: { page: 'https://a.example.com/', text: 'marked', title: 'Page', surface: 'tab', windowId: 7, at: 9 }, asMark: true }),
    ]) {
      const back = there({ post });
      expect(markOf(back)).toBe(markOf({ post }));
      expect(back).toMatchObject({ post: { id: 'one', at: 100, text: post.text, source: post.source } });
    }
    for (const one of [article(), article({ name: 'a-name' }), article({ of: { ...quote, kind: 30023, tags: [['d', 'old'], ['published_at', '3']] }, pictures: [picture], image: 'picture-1' })]) {
      const back = there({ article: one }, 'two');
      expect(markOf(back)).toBe(markOf({ article: one }));
      expect(back).toMatchObject({ article: { title: 'Title', topics: 'Bitcoin, open source', text: '# words', image: one.image } });
    }
  });

  it('never carries what opens a picture, and tells other apps nothing in the tags', () => {
    const inner = innerOf({ post: draft({ pictures: [picture], source: 'https://a.example.com/' }) });
    expect(JSON.stringify(inner)).not.toContain('secret');
    expect(inner.tags).toEqual([]);
    expect(there({ post: draft({ pictures: [picture] }) })).toMatchObject({ post: { pictures: [{ hash: picture.hash, key: '', nonce: '' }] } });
    expect(withOwnPictures([{ ...picture, key: '', nonce: '', alt: 'better words' }], [picture])).toEqual([{ ...picture, alt: 'better words' }]);
  });

  it('has another mark once something changed, and not when it is only saved again', () => {
    expect(markOf({ post: draft({ at: 200 }) })).toBe(markOf({ post: draft() }));
    expect(markOf({ post: draft({ text: 'other words' }) })).not.toBe(markOf({ post: draft() }));
    expect(markOf({ post: draft({ source: 'https://a.example.com/' }) })).not.toBe(markOf({ post: draft() }));
  });

  it('reads the drafts of other apps, and leaves what has no place here', () => {
    const read = (event: object) => readInner(JSON.stringify(event), 'x');
    expect(read({ kind: 1, created_at: 7, tags: [], content: 'hello' })).toEqual({ post: { id: 'x', at: 7, text: 'hello', pictures: [], source: null } });
    expect(read({ kind: 1, created_at: 7, tags: [['e', 'f'.repeat(64)]], content: 'an answer' })).toBeNull();
    expect(read({ kind: 30023, created_at: 7, tags: [['d', 'mine'], ['title', 'T'], ['t', 'nostr']], content: 'text' })).toMatchObject({ article: { title: 'T', topics: 'nostr', text: 'text', name: 'mine' } });
    expect(read({ kind: 30023, created_at: 7, tags: [['d', 'mine'], ['published_at', '5']], content: 'text' })).toMatchObject({ article: { of: { tags: [['d', 'mine'], ['published_at', '5']] } } });
    for (const bad of ['', 'null', '[]', '{"kind":1}', '{"kind":1,"tags":[[1]],"content":"x"}', '{"kind":14,"tags":[],"content":"x"}']) expect(readInner(bad, 'x')).toBeNull();
    expect(read({ kind: 1, tags: [], content: 'x', nostru: { text: 5, pictures: [{ hash: '../x' }, null], quote: { id: 'no' }, clip: 3, poll: { answers: 'x' } } })).toMatchObject({ post: { text: '', pictures: [] } });
  });
});
