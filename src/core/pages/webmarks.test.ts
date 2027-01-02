import type { NDKEvent } from '@nostr-dev-kit/ndk';
import { describe, expect, it } from 'vitest';
import { newestWebmarks, readWebmark, typedPage, webmarkOf } from './webmarks';

const event = (tags: string[][], more = {}) => ({ id: 'a', pubkey: 'p', kind: 39701, content: ' Worth it ', created_at: 1000, tags, ...more }) as unknown as NDKEvent;
const mark = { address: 'https://alice.test/post?a=1', title: ' Blog ', about: 'Good', topics: ['bread', 'slow food'] };

describe('web bookmarks', () => {
  it('have the address without https:// as their name', () => {
    const { post, at } = webmarkOf(mark, undefined, 500);
    expect(post).toEqual({ kind: 39701, content: 'Good', tags: [['d', 'alice.test/post?a=1'], ['published_at', '500'], ['title', 'Blog'], ['t', 'bread'], ['t', 'slow food']] });
    expect(readWebmark(event(post.tags, { content: post.content, created_at: at }))).toEqual({ ...mark, title: 'Blog', at: 500 });
    expect(webmarkOf({ ...mark, address: 'http://old.test/' }, undefined, 1).post.tags[0]).toEqual(['d', 'http://old.test/']);
  });

  it('keep their name, first date and what other apps added when they change', () => {
    const old = event([['d', 'alice.test/post/'], ['published_at', '900'], ['title', 'x'], ['t', 'x'], ['image', 'https://i.test']]);
    const { post, at } = webmarkOf(mark, old, 1000);
    expect(at).toBe(1001);
    expect(post.tags.slice(0, 2)).toEqual([['d', 'alice.test/post/'], ['published_at', '900']]);
    expect(post.tags.at(-1)).toEqual(['image', 'https://i.test']);
  });

  it('are read only when they name a web page', () => {
    expect(readWebmark(event([['d', 'alice.test/post']]))).toEqual({ address: 'https://alice.test/post', title: '', about: 'Worth it', topics: [], at: 1000 });
    expect(readWebmark(event([['d', 'https://alice.test/']]))?.address).toBe('https://alice.test/');
    for (const name of ['', 'javascript://alice.test/%0aalert(1)', 'ftp://alice.test', 'a b.test', 'word']) expect(readWebmark(event([['d', name]])), name).toBeNull();
    expect(readWebmark(event([['d', 'alice.test']], { kind: 1 }))).toBeNull();
    expect(readWebmark(event([['d', 'alice.test'], ['published_at', '99999']]))?.at).toBe(1000); // not later than it was made
  });

  it('show the newest version, the latest page first', () => {
    const list = newestWebmarks([
      event([['d', 'a.test'], ['title', 'old']]), event([['d', 'a.test'], ['title', 'new'], ['published_at', '1000']], { id: 'b', created_at: 2000 }),
      event([['d', 'b.test']], { id: 'c', created_at: 1500 }), event([['d', 'a.test']], { id: 'd', pubkey: 'q', created_at: 10 }), event([], { id: 'e' }),
    ]);
    expect(list.map(({ event: e }) => e.id)).toEqual(['c', 'b', 'd']);
    expect(list[1].mark.title).toBe('new');
  });

  it('take an address as people type it', () => {
    expect(typedPage(' alice.test/post ')).toBe('https://alice.test/post');
    expect(typedPage('http://alice.test/#part')).toBe('http://alice.test/');
    for (const text of ['', 'word', 'two words.test', 'javascript:alert(1)']) expect(typedPage(text), text).toBeNull();
  });
});
