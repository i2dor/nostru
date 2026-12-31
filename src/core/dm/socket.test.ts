import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { finalizeEvent, generateSecretKey, getPublicKey, type EventTemplate, type NostrEvent } from 'nostr-tools';
import { deliver, listenForWraps } from './socket';

class FakeSocket {
  static all: FakeSocket[] = [];
  sent: unknown[][] = [];
  closed = false;
  onopen: () => void = () => {};
  onmessage: (m: { data: string }) => void = () => {};
  onerror: () => void = () => {};
  onclose: () => void = () => {};
  constructor(public url: string) {
    if (!url.startsWith('wss://')) throw new SyntaxError('bad url');
    FakeSocket.all.push(this);
  }
  send(text: string) { this.sent.push(JSON.parse(text) as unknown[]); }
  close() { this.closed = true; }
  say(...parts: unknown[]) { this.onmessage({ data: JSON.stringify(parts) }); }
}

const me = generateSecretKey();
const pubkey = getPublicKey(me);
// Through JSON, as a relay sees it: the library marks its own events with a hidden sign that never leaves the browser
const wrap = JSON.parse(JSON.stringify(
  finalizeEvent({ kind: 1059, content: 'x', tags: [['p', pubkey]], created_at: 1000 }, generateSecretKey()),
)) as NostrEvent;

beforeEach(() => {
  FakeSocket.all = [];
  vi.stubGlobal('WebSocket', FakeSocket);
});
afterEach(() => { vi.useRealTimers(); });

describe('deliver', () => {
  it('counts the relays that took the event', async () => {
    const result = deliver(['wss://yes.test', 'wss://no.test', 'wss://has-it.test', 'wss://down.test', 'nonsense'], wrap);
    const [yes, no, hasIt, down] = FakeSocket.all;
    for (const ws of [yes, no, hasIt]) ws.onopen();
    expect(yes.sent).toEqual([['EVENT', wrap]]);
    yes.say('OK', wrap.id, true, '');
    no.say('OK', wrap.id, false, 'blocked: no');
    hasIt.say('OK', wrap.id, false, 'duplicate: known');
    down.onerror();
    expect(await result).toBe(2);
    expect(yes.closed).toBe(true);
  });

  it('signs in only when the relay refuses without it, with a key that is not the user\'s unless it was given', async () => {
    const result = deliver(['wss://a.test'], wrap);
    const [ws] = FakeSocket.all;
    ws.onopen();
    ws.say('AUTH', 'challenge-1');
    expect(ws.sent).toHaveLength(1);
    ws.say('OK', wrap.id, false, 'auth-required: sign in');
    const [type, answer] = ws.sent[1] as [string, NostrEvent];
    expect(type).toBe('AUTH');
    expect(answer).toMatchObject({ kind: 22242, tags: [['relay', 'wss://a.test'], ['challenge', 'challenge-1']] });
    expect(answer.pubkey).not.toBe(pubkey);
    ws.say('OK', answer.id, true, '');
    expect(ws.sent[2]).toEqual(['EVENT', wrap]);
    ws.say('OK', wrap.id, true, '');
    expect(await result).toBe(1);

    void deliver(['wss://mine.test'], wrap, me);
    const mine = FakeSocket.all[1];
    mine.onopen();
    mine.say('OK', wrap.id, false, 'auth-required: sign in');
    mine.say('AUTH', 'challenge-2');
    expect((mine.sent[1][1] as NostrEvent).pubkey).toBe(pubkey);
  });

  it('waits for a sign-in that is signed elsewhere, and gives up when it is refused', async () => {
    const phone = vi.fn(async (event: EventTemplate) => finalizeEvent(event, me));
    const result = deliver(['wss://mine.test'], wrap, phone);
    const [ws] = FakeSocket.all;
    ws.say('AUTH', 'c');
    ws.say('OK', wrap.id, false, 'auth-required: sign in');
    await vi.waitFor(() => expect(ws.sent).toHaveLength(1));
    const answer = ws.sent[0][1] as NostrEvent;
    expect(answer.pubkey).toBe(pubkey);
    ws.say('OK', answer.id, true, '');
    ws.say('OK', wrap.id, true, '');
    expect(await result).toBe(1);
    expect(phone).toHaveBeenCalledTimes(1);

    const refused = deliver(['wss://other.test'], wrap, () => Promise.reject(new Error('no')));
    FakeSocket.all[1].say('AUTH', 'c');
    FakeSocket.all[1].say('OK', wrap.id, false, 'auth-required: sign in');
    expect(await refused).toBe(0);
  });

  it('does not wait long for a silent relay when another one took the event', async () => {
    vi.useFakeTimers();
    const result = deliver(['wss://yes.test', 'wss://silent.test'], wrap);
    FakeSocket.all[0].say('OK', wrap.id, true, '');
    await vi.advanceTimersByTimeAsync(2000);
    expect(await result).toBe(1);
    expect(await deliver([], wrap)).toBe(0);
  });

  it('gives up on a relay that says nothing', async () => {
    vi.useFakeTimers();
    const result = deliver(['wss://silent.test'], wrap);
    await vi.advanceTimersByTimeAsync(10_000);
    expect(await result).toBe(0);
  });
});

describe('listenForWraps', () => {
  const start = (key: Uint8Array | null, since?: number) => {
    const on = { onEvent: vi.fn(), onStored: vi.fn(), onGone: vi.fn() };
    const stop = listenForWraps('wss://dm.test', pubkey, key, since, on);
    const ws = FakeSocket.all[0];
    ws.onopen();
    return { on, stop, ws };
  };

  it('asks for the messages of this account and hands over only those', () => {
    const { on, ws } = start(null, 500);
    expect(ws.sent[0]).toEqual(['REQ', 'dm', { kinds: [1059], '#p': [pubkey], since: 500 }]);
    ws.say('EVENT', 'dm', wrap);
    ws.say('EVENT', 'dm', { ...wrap, tags: [['p', 'f'.repeat(64)]] });
    ws.say('EVENT', 'dm', { ...wrap, kind: 1 });
    ws.say('EVENT', 'dm', { ...wrap, tags: [['p', pubkey], ['t', 'relay-check']] }); // Nostru's own question, no message
    ws.say('EOSE', 'dm');
    expect(on.onEvent).toHaveBeenCalledTimes(1);
    expect(on.onStored).toHaveBeenCalledTimes(1);
  });

  it('signs in when it can, then asks again', () => {
    const { on, ws } = start(me);
    ws.say('AUTH', 'c');
    const answer = ws.sent[1][1] as NostrEvent;
    expect(answer.pubkey).toBe(pubkey);
    ws.say('EOSE', 'dm'); // the empty answer from before the sign-in
    expect(on.onStored).not.toHaveBeenCalled();
    ws.say('OK', answer.id, true, '');
    expect(ws.sent[2][0]).toBe('REQ');
    ws.say('EOSE', 'dm');
    expect(on.onStored).toHaveBeenCalledTimes(1);
  });

  it('says once that the connection ended, and nothing after it was stopped', () => {
    const { on, ws } = start(null);
    ws.onerror();
    ws.onclose();
    expect(on.onGone).toHaveBeenCalledTimes(1);
    FakeSocket.all = [];
    const second = start(null);
    second.stop();
    second.ws.onclose();
    expect(second.ws.closed).toBe(true);
    expect(second.on.onGone).not.toHaveBeenCalled();
  });
});
