import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Event } from 'nostr-tools';
import { generateSecretKey, getPublicKey } from 'nostr-tools';
import { keptPool, takeLine, type Pool } from './kept';

const event = { id: 'e'.repeat(64) } as Event;
const relays = ['wss://a', 'wss://b'];

// One set of connections. take: what a relay answers to a question
class Wire {
  up = new Map<string, boolean>(relays.map(r => [r, true]));
  asked: Event[] = [];
  closed: (() => void)[] = [];
  onevent: ((e: Event) => void)[] = [];
  gone = false;
  take: () => Promise<string> = async () => 'ok';
  listConnectionStatus = () => this.up;
  subscribe = (_: string[], __: object, params: { onevent: (e: Event) => void; onclose: () => void }) => { this.onevent.push(params.onevent); this.closed.push(params.onclose); return { close: () => {} }; };
  publish = (_: string[], e: Event) => { this.asked.push(e); return relays.map(() => this.take()); };
  destroy = () => { this.gone = true; };
}

let wires: Wire[] = [];
const make = () => { const wire = new Wire(); wires.push(wire); return wire as unknown as Pool; };
beforeEach(() => { vi.useFakeTimers(); wires = []; });
afterEach(() => { vi.useRealTimers(); });

const ask = (pool: Pool) => Promise.any(pool.publish(relays, event) as Promise<string>[]);

describe('the connection to the signer app', () => {
  it('serves one question after the other', async () => {
    const pool = keptPool(make);
    pool.subscribe(relays, {}, {});
    await ask(pool);
    await vi.advanceTimersByTimeAsync(60_000);
    await ask(pool);
    expect(wires.length).toBe(1);
    expect(wires[0].asked.length).toBe(2);
    pool.destroy();
    expect(wires[0].gone).toBe(true);
  });

  it('is replaced after the computer slept, and when no relay is left', async () => {
    const pool = keptPool(make);
    pool.subscribe(relays, {}, {});
    await ask(pool);
    vi.setSystemTime(Date.now() + 3_600_000);
    await ask(pool);
    expect(wires.length).toBe(2);
    expect(wires[1].asked.length).toBe(1);
    expect(wires[1].onevent.length).toBe(1); // it listens there too
    wires[1].up = new Map();
    await ask(pool);
    expect(wires.length).toBe(3);
    pool.destroy();
    expect(wires.every(w => w.gone)).toBe(true);
  });

  it('sends the same question again when a dead connection takes nothing, and still hears the old one', async () => {
    const pool = keptPool(make);
    const heard = vi.fn();
    pool.subscribe(relays, {}, { onevent: heard });
    await ask(pool);
    wires[0].take = () => new Promise(() => {});
    const asked = ask(pool);
    await vi.advanceTimersByTimeAsync(2600);
    expect(await asked).toBe('ok');
    expect(wires[1].asked).toEqual([event]);
    wires[0].onevent[0](event);
    wires[1].onevent[0](event);
    expect(heard).toHaveBeenCalledTimes(2);
    expect(wires[0].gone).toBe(false);
    await vi.advanceTimersByTimeAsync(90_000);
    expect(wires[0].gone).toBe(true);
    pool.destroy();
  });

  it('says at once when nothing can be reached, but waits for the phone when a relay only keeps silent', async () => {
    const pool = keptPool(make);
    wires[0].up = new Map();
    wires[0].take = async () => 'connection failure: no';
    await expect(ask(pool)).rejects.toThrow();
    wires[0].take = async () => { throw new Error('publish timed out'); };
    expect(await ask(pool)).toBe('');
    pool.destroy();
  });

  it('comes back by itself when it closed, not more often than every half minute', async () => {
    const pool = keptPool(make);
    pool.subscribe(relays, {}, {});
    wires[0].closed[0]();
    await vi.advanceTimersByTimeAsync(20_000);
    expect(wires.length).toBe(1);
    await vi.advanceTimersByTimeAsync(20_000);
    expect(wires.length).toBe(2);
    pool.destroy();
  });
});

describe('a line that several use', () => {
  const session = () => ({ pubkey: 'f'.repeat(64), clientKey: generateSecretKey(), info: { signer: getPublicKey(generateSecretKey()), relays } });

  it('stays for the next one, then ends', async () => {
    const s = session();
    const first = takeLine(s, make);
    first.leave();
    const second = takeLine(s, make);
    expect(second.bunker).toBe(first.bunker);
    await vi.advanceTimersByTimeAsync(60_000);
    expect(wires[0].gone).toBe(false);
    first.leave(); // once is enough
    second.leave();
    await vi.advanceTimersByTimeAsync(21_000);
    expect(wires[0].gone).toBe(true);
  });

  it('ends at once when Nostru locks, after the last answer', () => {
    const s = session();
    const held = takeLine(s, make);
    const asking = takeLine(s, make);
    held.leave(true);
    expect(wires[0].gone).toBe(false);
    asking.leave();
    expect(wires[0].gone).toBe(true);
    expect(takeLine(s, make).bunker).not.toBe(held.bunker);
  });
});
