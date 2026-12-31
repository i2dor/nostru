import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { finalizeEvent, generateSecretKey, getPublicKey } from 'nostr-tools';
import { FollowerPages, FOLLOWERS_PAGE, askFollowers, countAt, followerFilters } from './followers';

const WHO = 'a'.repeat(64);

class FakeSocket {
  static all: FakeSocket[] = [];
  sent: [string, string, Record<string, unknown>][] = [];
  closed = false;
  onopen: () => void = () => {};
  onclose: () => void = () => {};
  onerror: () => void = () => {};
  onmessage: (m: { data: string }) => void = () => {};
  constructor(public url: string) {
    if (!url.startsWith('wss://')) throw new SyntaxError('bad url');
    FakeSocket.all.push(this);
  }
  send(text: string) { this.sent.push(JSON.parse(text)); }
  close() { this.closed = true; }
  say(...parts: unknown[]) { this.onmessage({ data: JSON.stringify(parts) }); }
}
const last = () => FakeSocket.all[FakeSocket.all.length - 1];

const list = (at: number, follows = WHO, key = generateSecretKey()) => finalizeEvent({ kind: 3, content: '', tags: [['p', follows]], created_at: at }, key);

beforeEach(() => { FakeSocket.all = []; vi.useFakeTimers(); vi.stubGlobal('WebSocket', FakeSocket); });
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

describe('followerFilters', () => {
  it('asks for all, or in parts for those among many people', () => {
    expect(followerFilters(WHO)).toEqual([{ kinds: [3], '#p': [WHO] }]);
    expect(followerFilters(WHO, [])).toEqual([]);
    expect(followerFilters(WHO, Array.from({ length: 1500 }, (_, i) => `${i}`)).map(f => f.authors!.length)).toEqual([1000, 500]);
  });
});

describe('countAt', () => {
  it('asks for numbers only, and closes when all of them came', () => {
    const onCounts = vi.fn();
    countAt('wss://relay.test', followerFilters(WHO, ['b', 'c']).concat(followerFilters(WHO)), onCounts);
    const ws = last();
    ws.onopen();
    expect(ws.sent.map(m => m[0])).toEqual(['COUNT', 'COUNT']);
    ws.say('COUNT', ws.sent[1][1], { count: 215000 });
    expect(onCounts).not.toHaveBeenCalled();
    ws.say('COUNT', ws.sent[0][1], { count: 2, approximate: false });
    expect(onCounts).toHaveBeenCalledWith([2, 215000]);
    expect(ws.closed).toBe(true);
  });

  it('takes a refusal, nonsense, silence and a lost connection as not known', () => {
    const answer = (act: (ws: FakeSocket) => void) => {
      const onCounts = vi.fn();
      countAt('wss://relay.test', followerFilters(WHO), onCounts);
      last().onopen();
      act(last());
      vi.advanceTimersByTime(20_000);
      expect(onCounts).toHaveBeenCalledTimes(1);
      expect(onCounts).toHaveBeenCalledWith([null]);
    };
    answer(ws => ws.say('CLOSED', ws.sent[0][1], 'error: unknown'));
    answer(ws => ws.say('COUNT', ws.sent[0][1], { count: '1e9' }));
    answer(ws => ws.say('COUNT', ws.sent[0][1], { count: -4 }));
    answer(ws => ws.say('COUNT', ws.sent[0][1]));
    answer(ws => { ws.say('NOTICE', 'what is COUNT?'); ws.say('COUNT', 'other', { count: 5 }); });
    answer(ws => ws.onclose());
  });

  it('says so for an address that is none, and nothing once it was stopped', () => {
    const bad = vi.fn();
    countAt('nonsense', followerFilters(WHO), bad);
    vi.advanceTimersByTime(1);
    expect(bad).toHaveBeenCalledWith([null]);
    const quiet = vi.fn();
    countAt('wss://relay.test', followerFilters(WHO), quiet)();
    expect(last().closed).toBe(true);
    last().onclose();
    vi.advanceTimersByTime(20_000);
    expect(quiet).not.toHaveBeenCalled();
  });
});

describe('askFollowers', () => {
  it('hands over only true lists that name the person', () => {
    const found = vi.fn();
    const end = vi.fn();
    askFollowers('wss://relay.test', followerFilters(WHO)[0], found, end);
    const ws = last();
    ws.onopen();
    const id = ws.sent[0][1];
    const good = list(100);
    ws.say('EVENT', id, good);
    ws.say('EVENT', id, { ...list(100), tags: [['p', WHO], ['p', 'c'.repeat(64)]] });
    ws.say('EVENT', id, list(100, 'c'.repeat(64)));
    ws.say('EVENT', 'other', list(100));
    ws.say('EVENT', id, null);
    ws.say('EOSE', id);
    expect(found.mock.calls).toEqual([[{ pubkey: good.pubkey, at: 100 }]]);
    expect(end).toHaveBeenCalledWith(true);
  });

  it('takes nobody who was not asked for', () => {
    const key = generateSecretKey();
    const found = vi.fn();
    askFollowers('wss://relay.test', followerFilters(WHO, [getPublicKey(key)])[0], found, vi.fn());
    last().onopen();
    last().say('EVENT', last().sent[0][1], list(100));
    last().say('EVENT', last().sent[0][1], list(100, WHO, key));
    expect(found).toHaveBeenCalledTimes(1);
  });
});

describe('FollowerPages', () => {
  const answer = (lists: ReturnType<typeof list>[]) => {
    const ws = last();
    ws.onopen();
    for (const one of lists) ws.say('EVENT', ws.sent[0][1], one);
    ws.say('EOSE', ws.sent[0][1]);
    return ws.sent[0][2];
  };

  it('stops after a page and goes on where it was', () => {
    const pages = new FollowerPages(['wss://one.test', 'wss://two.test'], followerFilters(WHO));
    const done = vi.fn();
    pages.more(vi.fn(), done);
    const first = Array.from({ length: FOLLOWERS_PAGE }, (_, i) => list(1000 - i));
    expect(answer(first)).toEqual({ kinds: [3], '#p': [WHO], limit: FOLLOWERS_PAGE });
    expect(done).toHaveBeenCalledTimes(1);
    expect(pages.found).toHaveLength(FOLLOWERS_PAGE);
    expect(pages.over).toBe(false);
    expect(FakeSocket.all).toHaveLength(1);

    pages.more(vi.fn(), done);
    const oldest = 1000 - FOLLOWERS_PAGE + 1;
    const extra = list(500);
    expect(answer([first[FOLLOWERS_PAGE - 1], extra]).until).toBe(oldest);
    expect(answer([extra]).until).toBe(500); // the end of the first relay
    const other = list(700);
    expect(last().url).toBe('wss://two.test');
    expect(answer([first[0], other])).not.toHaveProperty('until');
    answer([other]);
    expect(pages.over).toBe(true);
    expect(done).toHaveBeenCalledTimes(2);
    expect(pages.found).toHaveLength(FOLLOWERS_PAGE + 2);
  });

  it('goes to the next relay when one is silent, and ends with nobody', () => {
    const pages = new FollowerPages(['wss://one.test', 'wss://two.test'], followerFilters(WHO));
    const done = vi.fn();
    pages.more(vi.fn(), done);
    vi.advanceTimersByTime(15_000);
    expect(last().url).toBe('wss://two.test');
    last().onclose();
    expect(done).toHaveBeenCalledTimes(1);
    expect(pages.over).toBe(true);
    expect(pages.found).toEqual([]);
  });

  it('is quiet once it was stopped', () => {
    const pages = new FollowerPages(['wss://one.test', 'wss://two.test'], followerFilters(WHO));
    const done = vi.fn();
    pages.more(vi.fn(), done)();
    vi.advanceTimersByTime(60_000);
    expect(FakeSocket.all).toHaveLength(1);
    expect(done).not.toHaveBeenCalled();
  });
});
