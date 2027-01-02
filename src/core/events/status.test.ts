import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { isOver, publishStatus, statusOf, statusTags } from './status';

const NOW = 1_800_000_000;
const sent = vi.hoisted(() => ({ events: [] as { kind: number; content: string; tags: string[][]; created_at: number }[], fail: false }));
vi.mock('@nostr-dev-kit/ndk', () => ({
  NDKEvent: class {
    constructor(_ndk: unknown, written: object) { Object.assign(this, written); }
    async sign() { /* signed */ }
    async publish() { if (sent.fail) throw new Error('Not enough relays'); sent.events.push(this as never); }
  },
}));

const event = (content: string, tags: string[][], created_at = NOW) => ({ id: 'a', kind: 30315, content, tags, created_at });

beforeEach(() => { vi.useFakeTimers(); vi.setSystemTime(NOW * 1000); sent.events = []; sent.fail = false; });
afterEach(() => vi.useRealTimers());

describe('a status', () => {
  it('is read with its link and its end', () => {
    expect(statusOf(event('Sign up!', [['d', 'general'], ['r', 'https://nostr.world/x'], ['expiration', String(NOW + 60)]])))
      .toEqual({ sort: 'general', text: 'Sign up!', link: 'https://nostr.world/x', until: NOW + 60, at: NOW, id: 'a' });
  });

  it('takes only links that lead to the internet, and one line of plain words', () => {
    for (const link of ['javascript:alert(1)', 'http://a.test/', 'https://192.168.0.1/', 'https://me:pw@a.test/', 'spotify:search:x']) {
      expect(statusOf(event('x', [['d', 'music'], ['r', link]]))?.link).toBeNull();
    }
    expect(statusOf(event('one\n\n two\u202e\u200bthree', [['d', 'general']]))?.text).toBe('one two three');
    expect(Array.from(statusOf(event('😀'.repeat(500), [['d', 'general']]))!.text)).toHaveLength(200);
  });

  it('is nothing with another name, from the future or of another kind', () => {
    expect(statusOf(event('x', [['d', 'mood']]))).toBeNull();
    expect(statusOf(event('x', []))).toBeNull();
    expect(statusOf(event('x', [['d', 'general']], NOW + 3600))).toBeNull();
    expect(statusOf({ ...event('x', [['d', 'general']]), kind: 1 })).toBeNull();
  });

  it('is over when it is empty or its time has come', () => {
    const read = (content: string, end?: string) => statusOf(event(content, [['d', 'general'], ...(end ? [['expiration', end]] : [])]))!;
    expect(isOver(read(''))).toBe(true);
    expect(isOver(read('x'))).toBe(false);
    expect(isOver(read('x', String(NOW)))).toBe(true);
    expect(isOver(read('x', String(NOW + 1)))).toBe(false);
    expect(isOver(read('x', 'soon'))).toBe(false);
  });
});

describe('publishing a status', () => {
  it('writes the end and a link that can be used', () => {
    expect(statusTags({ link: '', hours: 0 }, NOW)).toEqual([['d', 'general']]);
    expect(statusTags({ link: ' https://a.test/b ', hours: 4 }, NOW)).toEqual([['d', 'general'], ['r', 'https://a.test/b'], ['expiration', String(NOW + 4 * 3600)]]);
  });

  it('is always newer than the one before it, and empty when it is taken away', async () => {
    await publishStatus({} as never, { text: '  Away  ', link: '', hours: 0 }, { at: NOW });
    await publishStatus({} as never, null, { at: NOW + 1 });
    expect(sent.events).toMatchObject([
      { kind: 30315, content: 'Away', tags: [['d', 'general']], created_at: NOW + 1 },
      { kind: 30315, content: '', tags: [['d', 'general']], created_at: NOW + 2 },
    ]);
  });

  it('says so when no relay takes it', async () => {
    sent.fail = true;
    await expect(publishStatus({} as never, { text: 'x', link: '', hours: 1 })).rejects.toThrow('No relay took it');
  });
});
