import { describe, it, expect, vi, beforeEach } from 'vitest';
import { finalizeEvent, generateSecretKey, getPublicKey } from 'nostr-tools';
import { askRelay } from './askRelay';

class FakeSocket {
  static last: FakeSocket;
  sent: unknown[][] = [];
  closed = false;
  onopen: () => void = () => {};
  onmessage: (m: { data: string }) => void = () => {};
  constructor(public url: string) {
    if (!url.startsWith('wss://')) throw new SyntaxError('bad url');
    FakeSocket.last = this;
  }
  send(text: string) { this.sent.push(JSON.parse(text) as unknown[]); }
  close() { this.closed = true; }
  say(...parts: unknown[]) { this.onmessage({ data: JSON.stringify(parts) }); }
}

const key = generateSecretKey();
const pubkey = getPublicKey(key);
const filter = { kinds: [3], authors: [pubkey] };
const list = finalizeEvent({ kind: 3, content: '', tags: [['p', 'a'.repeat(64)]], created_at: 1000 }, key);

function start() {
  const onEvent = vi.fn();
  const onAnswered = vi.fn();
  const stop = askRelay('wss://relay.test', filter, onEvent, onAnswered);
  const ws = FakeSocket.last;
  ws.onopen();
  return { onEvent, onAnswered, stop, ws, id: ws.sent[0][1] as string };
}

describe('askRelay', () => {
  beforeEach(() => { vi.stubGlobal('WebSocket', FakeSocket); });

  it('asks with the filter, hands over the event and says when the relay is done', () => {
    const { ws, id, onEvent, onAnswered } = start();
    expect(ws.sent[0]).toEqual(['REQ', id, filter]);
    ws.say('EVENT', id, list);
    expect(onAnswered).not.toHaveBeenCalled();
    ws.say('EOSE', id);
    expect(onEvent).toHaveBeenCalledTimes(1);
    expect(onAnswered).toHaveBeenCalledTimes(1);
  });

  it('ignores a forged event and one that was not asked for', () => {
    const { ws, id, onEvent } = start();
    ws.say('EVENT', id, { ...list, tags: [] });
    ws.say('EVENT', id, finalizeEvent({ kind: 1, content: 'hi', tags: [], created_at: 1000 }, key));
    ws.say('EVENT', id, finalizeEvent({ kind: 3, content: '', tags: [], created_at: 1000 }, generateSecretKey()));
    ws.say('EVENT', id, null);
    expect(onEvent).not.toHaveBeenCalled();
  });

  it('does not take a refusal for an answer', () => {
    const { ws, id, onAnswered } = start();
    ws.say('CLOSED', id, 'auth-required: sign in first');
    ws.say('NOTICE', 'too many requests');
    ws.onmessage({ data: 'not json' });
    expect(onAnswered).not.toHaveBeenCalled();
  });

  it('says nothing more once stopped, and closes the connection', () => {
    const { ws, id, onEvent, onAnswered, stop } = start();
    stop();
    ws.say('EVENT', id, list);
    ws.say('EOSE', id);
    expect(ws.closed).toBe(true);
    expect(onEvent).not.toHaveBeenCalled();
    expect(onAnswered).not.toHaveBeenCalled();
  });

  it('survives an address that is not valid', () => {
    expect(() => askRelay('nonsense', filter, vi.fn(), vi.fn())()).not.toThrow();
  });
});
