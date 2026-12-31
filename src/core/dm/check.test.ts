import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { generateSecretKey, getPublicKey, type NostrEvent } from 'nostr-tools';
import { checkMessageRelays } from './check';
import { isRelayCheck } from './socket';

class FakeSocket {
  static all: FakeSocket[] = [];
  sent: [string, NostrEvent][] = [];
  onopen: () => void = () => {};
  onmessage: (m: { data: string }) => void = () => {};
  onerror: () => void = () => {};
  onclose: () => void = () => {};
  constructor(public url: string) { FakeSocket.all.push(this); }
  send(text: string) { this.sent.push(JSON.parse(text) as [string, NostrEvent]); }
  close() {}
  say(...parts: unknown[]) { this.onmessage({ data: JSON.stringify(parts) }); }
}

const pubkey = getPublicKey(generateSecretKey());

beforeEach(() => {
  FakeSocket.all = [];
  vi.useFakeTimers();
  vi.stubGlobal('WebSocket', FakeSocket);
});
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

describe('checkMessageRelays', () => {
  it('tells a relay that takes messages from one that refuses them and one that says nothing', async () => {
    const result = checkMessageRelays(['wss://free.test', 'wss://paid.test', 'wss://down.test', 'wss://quiet.test'], pubkey);
    const [free, paid, down] = FakeSocket.all;
    for (const ws of FakeSocket.all) ws.onopen();
    free.say('OK', free.sent[0][1].id, true, '');
    paid.say('OK', paid.sent[0][1].id, false, 'restricted: pay first');
    down.onerror();
    await vi.advanceTimersByTimeAsync(10_000);
    expect([...await result]).toEqual([
      ['wss://free.test', 'taken'], ['wss://paid.test', 'refused'], ['wss://down.test', 'silent'], ['wss://quiet.test', 'silent'],
    ]);
  });

  it('comes as a stranger, signs in as one, and leaves nothing for long', async () => {
    const result = checkMessageRelays(['wss://a.test', 'wss://b.test'], pubkey);
    const [a, b] = FakeSocket.all;
    a.onopen();
    b.onopen();
    const envelope = a.sent[0][1];
    expect(envelope.kind).toBe(1059);
    expect(envelope.tags[0]).toEqual(['p', pubkey]);
    expect(envelope.pubkey).not.toBe(pubkey);
    expect(b.sent[0][1].pubkey).not.toBe(envelope.pubkey);
    expect(isRelayCheck(envelope)).toBe(true);
    expect(Number(envelope.tags.find(t => t[0] === 'expiration')![1]) - envelope.created_at).toBe(600);

    a.say('AUTH', 'c');
    a.say('OK', envelope.id, false, 'auth-required: who are you');
    const answer = a.sent[1][1];
    expect(answer.pubkey).toBe(envelope.pubkey);
    a.say('OK', answer.id, false, 'restricted: members only');
    b.say('OK', b.sent[0][1].id, true, '');
    expect([...(await result).values()]).toEqual(['refused', 'taken']);
  });
});
