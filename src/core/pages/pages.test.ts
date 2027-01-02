import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { NostrEvent } from 'nostr-tools';

const { asked, answers, wot } = vi.hoisted(() => ({
  asked: [] as { url: string; filter: Record<string, unknown> }[],
  answers: { events: [] as unknown[], stored: true },
  wot: { entries: [] as string[] },
}));
vi.mock('../dm/socket', () => ({
  listen: (url: string, filter: Record<string, unknown>, _key: null, on: { onEvent: (e: unknown) => void; onStored: () => void; onGone: () => void }) => {
    asked.push({ url, filter });
    setTimeout(() => {
      answers.events.forEach(on.onEvent);
      if (answers.stored) on.onStored();
      else on.onGone();
    });
    return () => {};
  },
}));
vi.mock('nostr-tools', () => ({ verifyEvent: (e: { sig: string }) => e.sig === 'good' }));
vi.mock('../store/wot', () => ({ getWotCache: async () => ({ entries: wot.entries }) }));
vi.mock('../store/blocks', () => ({ getBlocks: async () => ['blocked'] }));
vi.mock('../store/mutes', () => ({ getMutes: async () => [] }));

let session: Record<string, unknown> = {};
const setBadgeText = vi.fn(async (_badge: { tabId?: number; text: string }) => {});
const setBadgeBackgroundColor = vi.fn(async (_badge: { tabId?: number; color: string }) => {});
const setIcon = vi.fn(async (_icon: { tabId?: number; path: Record<number, string> }) => {});
const setTitle = vi.fn(async (_words: { tabId?: number; title: string }) => {});
vi.stubGlobal('chrome', {
  storage: {
    session: {
      get: async (key: string) => ({ [key]: session[key] }),
      set: async (values: Record<string, unknown>) => { Object.assign(session, values); },
      remove: async (keys: string[]) => { for (const key of keys) delete session[key]; },
    },
  },
  action: { setBadgeText, setBadgeBackgroundColor, setBadgeTextColor: async () => {}, setTitle, setIcon },
});

import { pageAddress, pageKey, writtenForms } from './address';
import { existsSync } from 'node:fs';
import { iconFor, showBadge } from './badge';
import { forgetPages, getPageCache, getPageCounts, getPageMarks, savePageCache, savePageFollows } from './cache';
import { countByPage, isPageComment, pageCommentTags, pageOf, postOf, withAnswered } from './comments';
import { everyoneFirst } from './newcomer';
import { keepOnPages, recount, refreshPages } from './refresh';

const PAGE = 'https://example.org/article';
let serial = 0;
const comment = (over: Partial<NostrEvent> = {}): NostrEvent => ({
  id: `id${++serial}`, pubkey: 'friend', kind: 1111, created_at: 1000 + serial, tags: pageCommentTags(PAGE), content: 'Good', sig: 'good', ...over,
});

beforeEach(() => {
  session = {};
  asked.length = 0;
  answers.events = [];
  answers.stored = true;
  wot.entries = ['friend', 'blocked'];
  setBadgeText.mockClear();
});

describe('the address of a page', () => {
  it('has no part after # and no tracking codes, and is null for pages of the browser', () => {
    expect(pageAddress('https://example.org/article?id=5&utm_source=x#part')).toBe('https://example.org/article?id=5');
    expect(pageAddress('chrome://settings')).toBeNull();
    expect(pageAddress(undefined)).toBeNull();
  });

  it('is one for all ways to write it, and different pages stay different', () => {
    const same = ['https://example.org/article', 'http://www.example.org/article/', 'https://EXAMPLE.org/article#top', 'https://example.org/article?fbclid=1'];
    expect(new Set(same.map(pageKey)).size).toBe(1);
    expect(pageKey('https://example.org/a?x=1&y=2')).toBe(pageKey('https://example.org/a?y=2&x=1'));
    expect(pageKey('https://example.org/a?x=1')).not.toBe(pageKey('https://example.org/a?x=2'));
    expect(pageKey('https://example.org/')).toBe(pageKey('https://example.org'));
  });

  it('is one for all addresses of a video', () => {
    const video = 'https://www.youtube.com/watch?v=abcdefghijk';
    for (const other of ['https://youtu.be/abcdefghijk?t=30', 'https://m.youtube.com/watch?list=L1&v=abcdefghijk', 'https://www.youtube.com/shorts/abcdefghijk']) {
      expect(pageAddress(other)).toBe(video);
    }
    expect(pageAddress('https://www.youtube.com/@someone')).toBe('https://www.youtube.com/@someone');
  });

  it('is asked for with and without a slash at the end', () => {
    expect(writtenForms(PAGE)).toEqual([PAGE, `${PAGE}/`]);
    expect(writtenForms(`${PAGE}/`)).toEqual([`${PAGE}/`, PAGE]);
    expect(writtenForms(`${PAGE}?id=5`)).toEqual([`${PAGE}?id=5`]);
  });
});

describe('comments', () => {
  it('belong to a page only when their root is a web page', () => {
    expect(pageOf(comment())).toBe(PAGE);
    expect(pageOf(comment({ tags: [['E', 'x'], ['K', '1']] }))).toBeNull();
    expect(pageOf(comment({ tags: [['I', 'isbn:123'], ['K', 'isbn']] }))).toBeNull();
    expect(pageOf(comment({ kind: 1 }))).toBeNull();
    expect(pageOf(comment({ tags: [['I', 'javascript:alert(1)'], ['K', 'web']] }))).toBeNull();
  });

  it('are left out when empty, far too long or from the future', () => {
    expect(isPageComment(comment(), 5000)).toBe(true);
    expect(isPageComment(comment({ content: ' ' }), 5000)).toBe(false);
    expect(isPageComment(comment({ content: 'x'.repeat(10_001) }), 5000)).toBe(false);
    expect(isPageComment(comment({ created_at: 9000 }), 5000)).toBe(false);
  });

  it('are counted per page, only from the given people', () => {
    const counts = countByPage([comment(), comment({ tags: pageCommentTags(`${PAGE}/`) }), comment({ pubkey: 'spam' })], new Set(['friend']));
    expect(counts).toEqual({ 'example.org/article': 2 });
  });
});

describe('answers', () => {
  it('bring along what they answer, also from people outside the network', () => {
    const post = (id: string, ...tags: string[][]) => ({ id, tags });
    const others = [post('stranger', ['e', 'first']), post('first'), post('spam')];
    expect(withAnswered([post('mine', ['E', 'mark'], ['e', 'stranger'])], [...others, post('mark')]).map(e => e.id)).toEqual(['mine', 'mark', 'stranger', 'first']);
    expect(withAnswered([post('mine')], others).map(e => e.id)).toEqual(['mine']);
    expect(postOf(post('mine', ['E', 'mark']))).toBe('mark');
  });
});

describe('looking for new comments', () => {
  const relays = ['wss://a', 'wss://b'];

  it('never names a page to the relays, and asks for the network alone only the first time', async () => {
    answers.events = [comment()];
    await refreshPages('me', relays);
    expect(asked).toHaveLength(8);
    for (const { filter } of asked) {
      if ((filter.kinds as number[])[0] === 9802) expect(filter).toMatchObject({ kinds: [9802] });
      else expect(filter).toMatchObject({ kinds: [1111, 1244], '#K': ['web'] });
      expect(filter['#I']).toBeUndefined();
      expect(filter['#i']).toBeUndefined();
      expect(filter['#r']).toBeUndefined();
    }
    expect(asked.filter(a => a.filter.authors)).toHaveLength(4);

    await refreshPages('me', relays); // too soon
    expect(asked).toHaveLength(8);

    await refreshPages('me', relays, 0); // the user wants the newest now
    expect(asked).toHaveLength(12);
    asked.splice(8);

    const cache = (await getPageCache('me'))!;
    await savePageCache('me', { ...cache, at: cache.at - 11 * 60_000 }, new Set());
    await refreshPages('me', relays);
    expect(asked.slice(8).map(a => a.filter.authors)).toEqual([undefined, undefined, undefined, undefined]);
    expect(asked[8].filter.since as number).toBeGreaterThan(asked[0].filter.since as number);
  });

  it('keeps each good comment once and counts those of the network, without blocked people', async () => {
    const good = comment();
    answers.events = [good, good, comment({ sig: 'bad' }), comment({ pubkey: 'stranger' }), comment({ pubkey: 'blocked' })];
    await refreshPages('me', relays);
    expect((await getPageCache('me'))!.events.map(e => e.pubkey).sort()).toEqual(['blocked', 'friend', 'stranger']);
    expect(await getPageCounts('me')).toEqual({ 'example.org/article': 1 });
  });

  it('counts the user and the people followed also without a list of the network', async () => {
    wot.entries = [];
    answers.events = [comment({ pubkey: 'me' }), comment({ pubkey: 'followed' }), comment({ pubkey: 'stranger' })];
    await refreshPages('me', relays);
    expect(await getPageCounts('me')).toEqual({ 'example.org/article': 1 });
    await savePageFollows('me', ['followed']);
    await recount('me');
    expect(await getPageCounts('me')).toEqual({ 'example.org/article': 2 });
  });

  it('counts highlights with the comments, and once more alone', async () => {
    const mark = (over: object = {}) => comment({ kind: 9802, tags: [['r', PAGE, 'source']], ...over });
    await keepOnPages('me', [comment(), mark(), mark({ pubkey: 'blocked' }), mark({ tags: [['e', 'post']] })]);
    expect((await getPageCache('me'))!.events).toHaveLength(3);
    expect(await getPageCounts('me')).toEqual({ 'example.org/article': 2 });
    expect(await getPageMarks('me')).toEqual({ 'example.org/article': 1 });
  });

  it('goes back further the first time when a relay has more, and stops when nothing new comes', async () => {
    answers.events = Array.from({ length: 120 }, () => comment({ pubkey: 'stranger' }));
    await refreshPages('me', ['wss://a']);
    const plain = asked.filter(a => (a.filter.kinds as number[])[0] === 1111 && !a.filter.authors);
    expect(plain).toHaveLength(4);
    expect(plain[0].filter.until).toBeUndefined();
    expect(plain[1].filter.until).toBe((answers.events[0] as NostrEvent).created_at - 1);
    expect((await getPageCache('me'))!.events).toHaveLength(120);

    asked.length = 0;
    await refreshPages('me', ['wss://a'], 0);
    expect(asked).toHaveLength(2);
  });

  it('starts from the same place again when no relay answered', async () => {
    answers.stored = false;
    await refreshPages('me', relays);
    expect((await getPageCache('me'))!.at).toBe(0);
  });

  it('keeps the network when spam fills the space', async () => {
    const spam = Array.from({ length: 400 }, () => comment({ pubkey: 'spam', content: 'x'.repeat(9000), created_at: 9999 }));
    await savePageCache('me', { at: 1, events: [...spam, comment()] }, new Set(['friend']));
    const kept = (await getPageCache('me'))!.events;
    expect(kept.length).toBeLessThan(400);
    expect(kept[0].pubkey).toBe('friend');
  });
});

describe('someone without a network', () => {
  const by = (pubkey: string) => ({ pubkey });
  it('sees everyone, until someone they know writes', () => {
    expect(everyoneFirst([], [by('a')], 'me')).toBe(true);
    expect(everyoneFirst([by('me')], [by('a')], 'me')).toBe(true);
    expect(everyoneFirst([by('friend')], [by('a')], 'me')).toBe(false);
    expect(everyoneFirst([], [], 'me')).toBe(false);
  });
});

describe('the icon', () => {
  it('has a green edge and no number on a page with comments, and none elsewhere, when turned off and when forgotten', async () => {
    answers.events = [comment()];
    await refreshPages('me', ['wss://a']);
    await showBadge({ id: 1, url: `${PAGE}/?utm_source=x` }, 'me');
    await showBadge({ id: 1, url: 'https://example.org/' }, 'me');
    await showBadge({ id: 1, url: PAGE }, null);
    await forgetPages('me');
    await showBadge({ id: 1, url: PAGE }, 'me');
    expect(setBadgeText.mock.calls.map(([badge]) => badge.text)).toEqual(['', '', '', '']);
    expect(setIcon.mock.calls.slice(-4).map(([icon]) => icon.path[32])).toEqual(['/icon/news/page.png', '/icon/32.png', '/icon/32.png', '/icon/32.png']);
  });

  it('has the number of what is new for the user, in the color of its kind, and the words name both', async () => {
    answers.events = [comment()];
    await refreshPages('me', ['wss://a']);
    const news = { count: 3, kinds: ['message' as const], words: ['3 new messages'] };
    await showBadge({ id: 1, url: PAGE }, 'me', news);
    await showBadge({ id: 1, url: PAGE }, null, { ...news, count: 120 });
    await showBadge({ id: 1, url: PAGE }, 'me');
    await showBadge({ id: 1, url: PAGE }, null);
    expect(setBadgeText.mock.calls.map(([badge]) => badge.text)).toEqual(['3', '99+', '', '']);
    expect(setIcon.mock.calls.slice(-4).map(([icon]) => icon.path[32])).toEqual(['/icon/news/page.png', '/icon/32.png', '/icon/news/page.png', '/icon/32.png']);
    const colors = setBadgeBackgroundColor.mock.calls.slice(-4).map(([badge]) => badge.color);
    expect(colors[0]).toBe(colors[1]);
    expect(setTitle.mock.calls.slice(-4).map(([words]) => words.title)).toEqual([
      'Nostru\n3 new messages\n1 comment on this page', 'Nostru\n3 new messages', 'Nostru\n1 comment on this page', 'Nostru',
    ]);
  });

  it('colors the strokes of the N for news of several kinds, and has every picture that it can ask for', () => {
    expect(iconFor(['message', 'zap', 'reaction'], false)).toEqual({ 32: '/icon/news/message-zap-reaction.png' });
    expect(iconFor(['message', 'zap', 'answer', 'reaction'], true)).toEqual({ 32: '/icon/news/message-zap-answer-page.png' });
    const kinds = ['message', 'zap', 'answer', 'reaction', 'repost'] as const;
    for (let some = 0; some < 2 ** kinds.length; some++) {
      for (const page of [false, true]) {
        for (const path of Object.values(iconFor(kinds.filter((_, i) => some & (1 << i)), page))) expect(existsSync(`public${path}`), path).toBe(true);
      }
    }
  });
});
