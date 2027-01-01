import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { NostrEvent } from 'nostr-tools';
import { dropArticle, getArticles, isEmptyArticle, NO_ARTICLE, putArticle, type ArticleDraft } from '../store/articles';
import { articleOf, nameFor, textOf, topicsIn } from './longform';

const draft = (over: Partial<ArticleDraft> = {}): ArticleDraft => ({ ...NO_ARTICLE, id: '1234-5678-9', at: 1, title: 'Ce mai e nou?', text: '## Salut', ...over });
const published = { id: 'x', pubkey: 'me', sig: 's', kind: 30023, created_at: 500, content: 'Old',
  tags: [['d', 'my-first'], ['title', 'First'], ['published_at', '100'], ['t', 'bitcoin'], ['t', 'open source'], ['zap', 'somebody'], ['client', 'Other']] } as NostrEvent;

describe('an article', () => {
  it('goes out with its title, its topics and a name of its own', () => {
    const { post, at } = articleOf(draft({ summary: ' Two\nlines ', topics: '#Bitcoin nostr bitcoin' }), 1000);
    expect(at).toBe(1000);
    expect(post).toEqual({ kind: 30023, content: '## Salut', tags: [
      ['d', 'ce-mai-e-nou-12345678'], ['title', 'Ce mai e nou?'], ['summary', 'Two lines'], ['published_at', '1000'], ['t', 'bitcoin'], ['t', 'nostr'],
    ] });
  });

  it('keeps its name, its first date and what others wrote into it when it is changed', () => {
    const { post, at } = articleOf({ ...textOf(published), title: 'Second', id: 'new', of: published }, 400); // the clock is behind
    expect(at).toBe(501);
    expect(post.tags).toEqual([['d', 'my-first'], ['title', 'Second'], ['published_at', '100'], ['t', 'bitcoin'], ['t', 'open source'], ['zap', 'somebody'], ['client', 'Other']]);
    expect(articleOf({ ...textOf(published), id: 'new', of: { ...published, tags: [['d', '']] } }, 400).post.tags.slice(0, 3)).toEqual([['d', ''], ['title', 'First'], ['published_at', '500']]);
  });

  it('has topics with and without commas, and a name in any language', () => {
    expect(topicsIn('open source, #Nostr,, nostr')).toEqual(['open source', 'nostr']);
    expect(topicsIn('')).toEqual([]);
    expect(topicsIn(textOf({ ...published, tags: [['t', 'open source']] }).topics)).toEqual(['open source']);
    expect(nameFor('Întrebări și răspunsuri!', 'abcdefghij')).toBe('intrebari-si-raspunsuri-abcdefgh');
    expect(nameFor('你好', 'abcdefghij')).toBe('abcdefgh');
  });
});

describe('articles that are being written', () => {
  const store: Record<string, unknown> = {};
  beforeEach(() => {
    for (const k of Object.keys(store)) delete store[k];
    vi.stubGlobal('navigator', { locks: { request: (_: string, work: () => unknown) => work() } });
    vi.stubGlobal('chrome', { storage: { local: {
      get: async (k: string) => (k in store ? { [k]: store[k] } : {}),
      set: async (o: object) => { Object.assign(store, o); },
      remove: async (k: string) => { delete store[k]; },
    } } });
  });
  const ME = 'a'.repeat(64), KEY = '1'.repeat(64);

  it('wait encrypted, each one once, until they are dropped', async () => {
    await putArticle(ME, KEY, draft());
    await putArticle(ME, KEY, draft({ id: 'b', title: 'Other' }));
    await putArticle(ME, KEY, draft({ title: 'Changed' }));
    expect(JSON.stringify(store)).not.toContain('Salut');
    expect((await getArticles(ME, KEY)).map(d => d.title)).toEqual(['Changed', 'Other']);
    await dropArticle(ME, KEY, 'b');
    await dropArticle(ME, KEY, '1234-5678-9');
    expect(store).toEqual({});
    expect(isEmptyArticle({ ...NO_ARTICLE, text: ' \n' })).toBe(true);
  });
});
