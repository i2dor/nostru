import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { finalizeEvent, generateSecretKey, type NostrEvent } from 'nostr-tools';
import { createNDK } from './instance';

// A relay that can be cut off, as when a computer sleeps
class Socket {
  static all: Socket[] = [];
  static OPEN = 1;
  static CONNECTING = 0;
  readyState = 0;
  sent: unknown[][] = [];
  onopen?: () => void;
  onclose?: () => void;
  onmessage?: (e: { data: string }) => void;
  constructor(readonly url: string) { Socket.all.push(this); setTimeout(() => { this.readyState = 1; this.onopen?.(); }, 1); }
  send(text: string) {
    const message = JSON.parse(text) as [string, string, ...unknown[]];
    this.sent.push(message);
    if (message[0] === 'REQ') setTimeout(() => this.say(['EOSE', message[1]]), 1);
  }
  say(message: unknown[]) { this.onmessage?.({ data: JSON.stringify(message) }); }
  close() { if (this.readyState === 3) return; this.readyState = 3; this.onclose?.(); }
  addEventListener() {}
  removeEventListener() {}
}

beforeEach(() => { vi.useFakeTimers(); Socket.all = []; vi.stubGlobal('WebSocket', Socket); });
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

it('goes on listening after a connection that was lost', async () => {
  const ndk = createNDK('1'.repeat(64), ['wss://a.test/']);
  void ndk.connect();
  await vi.advanceTimersByTimeAsync(50);
  const got: string[] = [];
  const open = ndk.subscribe({ kinds: [7], '#p': ['b'.repeat(64)] }, { closeOnEose: false });
  open.on('event', e => got.push(e.content));
  ndk.subscribe({ kinds: [1], limit: 3 }, { closeOnEose: true }); // over before the connection is lost
  await vi.advanceTimersByTimeAsync(500);

  Socket.all[0].close();
  await vi.advanceTimersByTimeAsync(70_000);
  const again = Socket.all.filter(s => s.url === 'wss://a.test/').at(-1)!;
  expect(again).not.toBe(Socket.all[0]);
  const asked = again.sent.filter(m => m[0] === 'REQ');
  expect(asked).toHaveLength(1);
  expect(asked[0][2]).toEqual({ kinds: [7], '#p': ['b'.repeat(64)] });

  const like: NostrEvent = finalizeEvent({ kind: 7, content: '+', tags: [['p', 'b'.repeat(64)]], created_at: 1000 }, generateSecretKey());
  again.say(['EVENT', asked[0][1], like]);
  await vi.advanceTimersByTimeAsync(50);
  expect(got).toEqual(['+']);

  // The relay ends the subscription by itself, twice
  for (const wait of [3000, 30_000]) {
    again.sent = [];
    again.say(['CLOSED', asked[0][1], 'auth-required: sign in first']);
    await vi.advanceTimersByTimeAsync(wait - 1000);
    expect(again.sent).toEqual([]);
    await vi.advanceTimersByTimeAsync(1500);
    expect(again.sent).toEqual([asked[0]]);
  }

  open.stop();
  again.close();
  await vi.advanceTimersByTimeAsync(70_000);
  expect(Socket.all.at(-1)!.sent.filter(m => m[0] === 'REQ')).toHaveLength(0);
});
