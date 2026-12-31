import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { NostrEvent } from 'nostr-tools';

vi.mock('nostr-tools', () => ({ verifyEvent: (event: { sig: string }) => event.sig === 'good' }));

const disk: Record<string, unknown> = {};
const have: Record<string, NostrEvent[] | 'silent' | 'refuses'> = {};

// Relays that keep what they get
class FakeSocket {
  onopen: () => void = () => {};
  onclose: () => void = () => {};
  onmessage: (m: { data: string }) => void = () => {};
  constructor(public url: string) { if (have[url] !== 'silent') setTimeout(() => this.onopen(), 1); }
  close() {}
  say(...parts: unknown[]) { this.onmessage({ data: JSON.stringify(parts) }); }
  send(text: string) {
    const [type, one] = JSON.parse(text) as [string, string & NostrEvent];
    const events = have[this.url];
    setTimeout(() => {
      if (type === 'REQ') {
        for (const event of Array.isArray(events) ? events : []) this.say('EVENT', one, event);
        this.say('EOSE', one);
      } else if (!Array.isArray(events)) this.say('OK', one.id, false, 'rate-limited: slow down');
      else { events.push(one); this.say('OK', one.id, true, ''); }
    }, 1);
  }
}

import { MAKER } from '../feed/maker';
import { AWARD_KIND, DEFINITION_KIND, addressOfBadge } from './badges';
import { fillRelays, lacking, sendEverywhere, wanted } from './spread';

const event = (id: string, kind: number, at: number, tags: string[][], extra: Partial<NostrEvent> = {}): NostrEvent => ({ id, kind, created_at: at, tags, pubkey: MAKER, content: '', sig: 'good', ...extra });
const award = (id: string, at = 100, extra: Partial<NostrEvent> = {}) => event(id, AWARD_KIND, at, [['a', addressOfBadge('inner-circle')], ['p', 'ab'.repeat(32)]], extra);
const about = (id: string, at: number) => event(id, DEFINITION_KIND, at, [['d', 'inner-circle']]);
const idsAt = (url: string) => (have[url] as NostrEvent[]).map(one => one.id).sort();

beforeEach(() => {
  for (const key of Object.keys(disk)) delete disk[key];
  for (const key of Object.keys(have)) delete have[key];
  vi.useFakeTimers();
  vi.stubGlobal('WebSocket', FakeSocket);
  vi.stubGlobal('chrome', { storage: { local: {
    get: async (key: string) => ({ [key]: disk[key] }),
    set: async (data: Record<string, unknown>) => { Object.assign(disk, structuredClone(data)); },
  } } });
});
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });
const run = async <T>(work: Promise<T>) => { await vi.advanceTimersByTimeAsync(30_000); return work; };

describe('wanted', () => {
  it('keeps every award and the newest description, and nothing of others', () => {
    const list = wanted([about('d1', 1), award('a1', 2), about('d2', 5), award('a2', 9), award('a1', 2), award('x', 3, { pubkey: 'cd'.repeat(32) }), event('n', 1, 4, [])]);
    expect(list.map(one => one.id)).toEqual(['a1', 'd2', 'a2']);
  });

  it('leaves out what the maker took back', () => {
    expect(wanted([award('a1'), award('a2'), event('del', 5, 200, [['e', 'a1']])]).map(one => one.id)).toEqual(['a2']);
    expect(wanted([award('a1'), event('del', 5, 200, [['e', 'a1']], { pubkey: 'cd'.repeat(32) })])).toHaveLength(1);
  });

  it('says what a relay lacks', () => {
    expect(lacking([award('a1'), award('a2')], [award('a1')]).map(one => one.id)).toEqual(['a2']);
  });
});

describe('fillRelays', () => {
  it('brings each relay the awards that only another one has', async () => {
    Object.assign(have, { 'wss://one': [award('a1'), award('a2'), about('d', 1)], 'wss://two': [award('a2')], 'wss://three': 'silent' });
    await run(fillRelays(['wss://one', 'wss://two', 'wss://three']));
    expect(idsAt('wss://two')).toEqual(['a1', 'a2', 'd']);
    expect(idsAt('wss://one')).toEqual(['a1', 'a2', 'd']);
  });

  it('passes on nothing with a false signature', async () => {
    Object.assign(have, { 'wss://one': [award('a1', 100, { sig: 'bad' })], 'wss://two': [] });
    await run(fillRelays(['wss://one', 'wss://two']));
    expect(have['wss://two']).toEqual([]);
  });

  it('knows its own awards also when the relay that has them is away', async () => {
    Object.assign(have, { 'wss://one': [], 'wss://two': 'refuses' });
    expect(await run(sendEverywhere(['wss://one', 'wss://two'], [award('a1')]))).toEqual(['wss://one']);
    Object.assign(have, { 'wss://one': 'silent', 'wss://two': [] });
    await run(fillRelays(['wss://one', 'wss://two']));
    expect(idsAt('wss://two')).toEqual(['a1']);
  });
});

describe('sendEverywhere', () => {
  it('forgets an award that no relay took, so that it does not go out later', async () => {
    Object.assign(have, { 'wss://one': 'refuses', 'wss://two': 'silent' });
    expect(await run(sendEverywhere(['wss://one', 'wss://two'], [award('a1')]))).toEqual([]);
    Object.assign(have, { 'wss://one': [], 'wss://two': [] });
    await run(fillRelays(['wss://one', 'wss://two']));
    expect(have['wss://one']).toEqual([]);
  });
});
