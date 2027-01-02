import { describe, expect, it } from 'vitest';
import type { NostrEvent } from 'nostr-tools';
import { pageCommentTags } from './comments';
import { newsOnPages, talkedPages } from './talked';

let n = 0;
const say = (pubkey: string, page: string, created_at: number, tags: string[][] = []) =>
  ({ id: `${++n}`, pubkey, kind: 1111, created_at, content: 'x', sig: '', tags: [...pageCommentTags(page), ...tags] }) as NostrEvent;

const A = 'https://a.test/one';
const B = 'https://www.b.test/two/';
const events = [
  say('ana', A, 10), say('me', A, 20), say('ana', `${A}?utm_source=x`, 30), say('stranger', A, 40), say('bob', A, 50, [['p', 'me']]),
  say('ana', B, 60), say('stranger', 'https://spam.test/', 70),
];

describe('pages that people talk about', () => {
  it('stand with the newest first, and only the words of those who count', () => {
    const pages = talkedPages(events, 'me', who => who !== 'stranger');
    expect(pages.map(({ key, count, wrote, fresh }) => ({ key, count, wrote, fresh }))).toEqual([
      { key: 'b.test/two', count: 1, wrote: false, fresh: 0 },
      { key: 'a.test/one', count: 4, wrote: true, fresh: 2 },
    ]);
    expect(pages[1].last.pubkey).toBe('bob');
  });

  it('give news only where the user wrote, after that, and not twice', () => {
    expect(newsOnPages(events, 'me', () => false).map(event => event.created_at)).toEqual([40, 30]);
    expect(newsOnPages(events, 'me', who => who === 'stranger').map(event => event.created_at)).toEqual([30]);
    expect(newsOnPages(events, 'nobody', () => false)).toEqual([]);
    expect(newsOnPages([...events, { ...events[3], id: 'odd', tags: [...events[3].tags, []] }], 'me', () => false)).toHaveLength(3); // an empty tag breaks nothing
  });
});
