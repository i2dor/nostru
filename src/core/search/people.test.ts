import { afterEach, describe, expect, it, vi } from 'vitest';
import { finalizeEvent, generateSecretKey, getPublicKey } from 'nostr-tools';
import { npubEncode, nprofileEncode, nsecEncode, neventEncode } from 'nostr-tools/nip19';
import { knownProfile } from '../feed/profiles';
import { askPopular, fit, rankPeople, whatIs, whoHas } from './people';

const key = (n: number) => n.toString(16).padStart(64, '0');

describe('what was typed', () => {
  it('knows names, addresses, topics and codes', () => {
    const pubkey = getPublicKey(generateSecretKey());
    expect(whatIs('  ')).toEqual({ is: 'nothing' });
    expect(whatIs('lontivero')).toEqual({ is: 'words' });
    expect(whatIs('@ana')).toEqual({ is: 'words' });
    expect(whatIs('Lucas@Nostru.net')).toEqual({ is: 'address', name: 'lucas', domain: 'nostru.net' });
    expect(whatIs('ana@nostru')).toEqual({ is: 'words' });
    expect(whatIs('#bitcoin')).toEqual({ is: 'topic' });
    expect(whatIs(`nostr:${npubEncode(pubkey)}`)).toEqual({ is: 'code', opens: { action: 'open-profile', pubkey } });
    expect(whatIs(nprofileEncode({ pubkey, relays: ['wss://a.test', 'ws://b.test'] })))
      .toEqual({ is: 'code', opens: { action: 'open-profile', pubkey, relays: ['wss://a.test'] } });
    expect(whatIs(neventEncode({ id: key(7) }))).toMatchObject({ is: 'code', opens: { action: 'open-note' } });
    expect(whatIs(npubEncode(pubkey).slice(0, 40))).toEqual({ is: 'half-code' });
  });

  it('never takes a private key for words', () => {
    const nsec = nsecEncode(generateSecretKey());
    for (const text of [nsec, ` ${nsec.toUpperCase()} `, `my key ${nsec}`, nsec.slice(0, 30), 'nostrupay1qqqqqqqqqq', 'ncryptsec1qgg9947rlpvqu']) expect(whatIs(text)).toEqual({ is: 'secret' });
  });
});

describe('order of the people', () => {
  it('fits whole names better than their beginning, and that better than the middle', () => {
    expect(fit('Jack', ['jack'])).toBe(0);
    expect(fit('jack', ['x', 'jack@primal.net'])).toBe(0);
    expect(fit('jack', ['Jackie'])).toBe(1);
    expect(fit('stefan', ['Ion Ștefan'])).toBe(2);
    expect(fit('ana', ['Banana'])).toBe(3);
    expect(fit('ana', ['Bob'])).toBeNull();
  });

  it('puts friends first, then the network, then those that many follow', () => {
    const names: Record<string, string[]> = {
      friend: ['Jack of mine'], near: ['jack'], famous: ['jack'], second: ['jack mallers'], empty: ['jack'], other: ['Bob'], fruit: ['blackjacks'], about: ['Zoe'],
    };
    const around = { close: new Set(['other', 'friend']), network: new Set(['near', 'friend']), popular: ['famous', 'second'], others: ['about', 'empty', 'famous'] };
    expect(rankPeople('jack', around, p => names[p], ['fruit', 'near'])).toEqual(['friend', 'near', 'famous', 'second', 'empty', 'fruit', 'about']);
  });
});

describe('asking', () => {
  afterEach(() => vi.unstubAllGlobals());

  function server(answer: (id: string, filter: unknown) => unknown[][]) {
    vi.stubGlobal('WebSocket', class {
      onopen?: () => void; onmessage?: (m: { data: string }) => void; onclose?: () => void; onerror?: () => void;
      constructor() { setTimeout(() => this.onopen?.(), 0); }
      send(text: string) { const [, id, filter] = JSON.parse(text) as [string, string, unknown]; for (const one of answer(id, filter)) this.onmessage?.({ data: JSON.stringify(one) }); }
      close() { /* nothing to close */ }
    });
  }

  it('takes only profiles that their owners signed, the most followed first', async () => {
    const profile = (name: string) => { const sk = generateSecretKey(); return finalizeEvent({ kind: 0, created_at: 1, tags: [], content: JSON.stringify({ name }) }, sk); };
    const [small, big, forged] = [profile('ana'), profile('Ana Pop'), { ...profile('ana'), content: '{"name":"thief"}' }];
    let asked: unknown;
    server((id, filter) => {
      asked = filter;
      return [['EVENT', id, small], ['EVENT', id, forged], ['EVENT', id, big], ['EVENT', id, { kind: 10000108, content: JSON.stringify({ [big.pubkey]: 900, [small.pubkey]: 2 }) }], ['EOSE', id]];
    });
    const found = await new Promise(resolve => { askPopular('ana', (people, answered) => resolve({ people, answered })); });
    expect(asked).toEqual({ cache: ['user_search', { query: 'ana', limit: 30 }] });
    expect(found).toEqual({ people: [big.pubkey, small.pubkey], answered: true });
    expect(knownProfile(big.pubkey)?.name).toBe('Ana Pop');
    expect(knownProfile(forged.pubkey)).toBeNull();
  });

  it('asks the domain itself who has an address', async () => {
    const ask = vi.fn(async (_url: string, _how: RequestInit) => ({ ok: true, json: async () => ({ names: { ana: key(5), bad: 'x' } }) }));
    vi.stubGlobal('fetch', ask);
    expect(await whoHas('ana', 'nostru.net')).toBe(key(5));
    expect(ask.mock.calls[0][0]).toBe('https://nostru.net/.well-known/nostr.json?name=ana');
    expect(ask.mock.calls[0][1].credentials).toBe('omit');
    expect(await whoHas('bad', 'nostru.net')).toBeNull();
    expect(await whoHas('toString', 'nostru.net')).toBeNull();
    vi.stubGlobal('fetch', vi.fn(async () => { throw new Error('gone'); }));
    expect(await whoHas('ana', 'nostru.net')).toBeNull();
  });
});
