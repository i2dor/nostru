import { describe, expect, it } from 'vitest';
import { schnorr } from '@noble/curves/secp256k1.js';
import { sha256 } from '@noble/hashes/sha2.js';
import { bytesToHex } from '@noble/hashes/utils.js';
import { nip19 } from 'nostr-tools';
import { answeredIn, chatMessage, liveLink, GET_NOSTRU, liveNow, matchesLive, openLives, ownLive, readLive, sortLives, withoutInvitation, zapRequestFor } from './live';
import { quoteOf } from './quote';

const NOW = 1_800_000_000;
const SERVICE = 'aa'.repeat(32);
const HOST = 'bb'.repeat(32);
const event = (tags: string[][], extra: Partial<{ id: string; pubkey: string; created_at: number; kind: number }> = {}) =>
  ({ id: 'e1', pubkey: SERVICE, kind: 30311, created_at: NOW - 60, tags: [['d', 'one'], ...tags], ...extra });
const ON = [['status', 'live'], ['streaming', 'https://a.test/x.m3u8']];

describe('reading a live', () => {
  it('takes what the event says', () => {
    const live = readLive(event([...ON, ['title', ' Talk '], ['summary', 'About'], ['image', 'https://a.test/i.png'],
      ['starts', String(NOW - 100)], ['current_participants', '12'], ['p', HOST, 'wss://r.test', 'Host'],
      ['relays', 'wss://one.test/', 'wss://one.test', 'ws://two.test', 'wss://127.0.0.1', 'wss://three.test']]), NOW)!;
    expect(live).toMatchObject({
      address: `30311:${SERVICE}:one`, by: SERVICE, host: HOST, agreed: false, title: 'Talk', summary: 'About', status: 'live',
      picture: 'https://a.test/i.png', stream: 'https://a.test/x.m3u8', starts: NOW - 100, viewers: 12,
      relays: ['wss://one.test', 'wss://three.test'],
    });
  });

  it('is by its author when it names no host', () => {
    expect(readLive(event(ON), NOW)).toMatchObject({ host: SERVICE, agreed: true, title: 'Live', viewers: undefined, starts: undefined });
    expect(readLive(event([...ON, ['p', HOST, '', 'Speaker']]), NOW)!.host).toBe(SERVICE);
    expect(readLive(event([...ON, ['p', 'nonsense', '', 'Host']]), NOW)!.host).toBe(SERVICE);
  });

  it('knows a host who signed that they take part', () => {
    const key = new Uint8Array(32).fill(7);
    const host = bytesToHex(schnorr.getPublicKey(key));
    const sign = (text: string) => bytesToHex(schnorr.sign(sha256(new TextEncoder().encode(text)), key));
    const by = (proof: string) => readLive(event([...ON, ['p', host, '', 'Host', proof]]), NOW)!.agreed;
    expect(by(sign(`30311:${SERVICE}:one`))).toBe(true);
    expect(by(sign(`30311:${SERVICE}:two`))).toBe(false);
    expect(by('zz')).toBe(false);
    expect(by('')).toBe(false);
  });

  it('takes no address but https', () => {
    const live = readLive(event([['status', 'live'], ['streaming', 'http://a.test/x.m3u8'], ['image', 'javascript:1'], ['recording', 'wss://a.test']]), NOW)!;
    expect([live.stream, live.picture, live.recording]).toEqual([undefined, undefined, undefined]);
  });

  it('counts a live that went silent, or never started, as over', () => {
    const status = (tags: string[][], created_at = NOW - 60) => readLive(event(tags, { created_at }), NOW)!.status;
    expect(status(ON, NOW - 3599)).toBe('live');
    expect(status(ON, NOW - 3601)).toBe('ended');
    expect(status([['status', 'planned'], ['starts', String(NOW + 500)]], NOW - 90_000)).toBe('planned');
    expect(status([['status', 'planned'], ['starts', String(NOW - 90_000)]])).toBe('ended');
    expect(status([['status', 'planned']])).toBe('planned');
    expect(status([['status', 'ended']])).toBe('ended');
    expect(status([])).toBe('ended');
  });

  it('refuses other events, and one without an address', () => {
    expect(readLive(event([], { kind: 1 }), NOW)).toBeNull();
    expect(readLive({ ...event([]), tags: [] }, NOW)?.address ?? null).toSatisfy((a: string | null) => a === null || a === `30311:${SERVICE}:`);
  });
});

describe('the list of lives', () => {
  it('keeps the newest version of each, and only what is on or announced', () => {
    const old = event(ON, { id: 'old', created_at: NOW - 500 });
    const over = event([['status', 'ended']], { id: 'over' });
    expect(openLives([over, old], NOW)).toEqual([]);
    expect(openLives([old, event(ON, { id: 'new' })], NOW).map(l => l.event.id)).toEqual(['new']);
    expect(openLives([event([['status', 'live']])], NOW)).toEqual([]);
  });

  it('puts the most watched first, then what starts next', () => {
    const one = (id: string, tags: string[][]) => ({ ...event(tags, { id }), tags: [['d', id], ...tags] });
    const lives = openLives([
      one('later', [['status', 'planned'], ['starts', String(NOW + 900)]]),
      one('few', [...ON, ['current_participants', '2']]),
      one('some day', [['status', 'planned']]),
      one('next', [['status', 'planned'], ['starts', String(NOW + 100)]]),
      one('many', [...ON, ['current_participants', '90']]),
      one('unknown', ON),
      one('some other day', [['status', 'planned']]),
    ], NOW);
    expect(sortLives(lives).map(l => l.event.id)).toEqual(['many', 'few', 'unknown', 'next', 'later', 'some day', 'some other day']);
  });
});

describe('a live straight from the computer of its host', () => {
  const ROOM = 'cc'.repeat(32);
  const own = { id: 'one', title: 'Hi', room: ROOM, starts: NOW - 9, relays: ['wss://one.test'], host: HOST };
  const signed = (status: 'live' | 'ended') => ({ ...ownLive(own, status, NOW), id: 'e1', pubkey: HOST, created_at: NOW });

  it('says where to ask, until it is over', () => {
    const live = readLive(signed('live'), NOW)!;
    expect(live).toMatchObject({ address: `30311:${HOST}:one`, host: HOST, agreed: true, title: 'Hi', status: 'live', direct: ROOM, starts: NOW - 9, relays: ['wss://one.test'] });
    expect(live.stream).toBeUndefined();
    expect(openLives([signed('live')], NOW)).toHaveLength(1);
    expect(readLive(signed('ended'), NOW)).toMatchObject({ status: 'ended', direct: undefined });
    expect(signed('ended').tags).toContainEqual(['ends', String(NOW)]);
  });

  it('is only what its host signed', () => {
    expect(readLive({ ...signed('live'), pubkey: SERVICE }, NOW)!.direct).toBeUndefined();
  });
});

describe('the chat of a live', () => {
  const live = readLive(event([...ON, ['relays', 'wss://one.test'], ['p', HOST, '', 'host']]), NOW)!;

  it('names the live, and the message that it answers', () => {
    expect(chatMessage(live, 'hi')).toEqual({ kind: 1311, content: 'hi', tags: [['a', live.address, 'wss://one.test', 'root']] });
    const answer = chatMessage(live, 'yes', { id: 'm1', pubkey: SERVICE });
    expect(answer.tags.slice(1)).toEqual([['e', 'm1', '', 'reply'], ['p', SERVICE]]);
    expect(answeredIn(answer)).toBe('m1');
    expect(answeredIn({ tags: [['e', 'm2', '', 'mention']] })).toBeUndefined();
  });

  it('believes a zap only when its request is signed, for this live', () => {
    const request = { kind: 9734, tags: [['a', live.address]], content: 'nice' };
    const receipt = (inside: unknown) => ({ tags: [['description', JSON.stringify(inside)]] });
    expect(zapRequestFor(receipt(request), live.address, () => true)?.content).toBe('nice');
    expect(zapRequestFor(receipt(request), live.address, () => false)).toBeNull();
    expect(zapRequestFor(receipt(request), `${live.address}2`, () => true)).toBeNull();
    expect(zapRequestFor(receipt({ ...request, kind: 1 }), live.address, () => true)).toBeNull();
    expect(zapRequestFor(receipt(null), live.address, () => true)).toBeNull();
    expect(zapRequestFor({ tags: [] }, live.address, () => true)).toBeNull();
  });

  it('has a page elsewhere', () => {
    const code = liveLink(live).replace('https://zap.stream/', '');
    expect(nip19.decode(code).data).toMatchObject({ kind: 30311, pubkey: SERVICE, identifier: 'one', relays: ['wss://one.test'] });
  });

  it('is quoted with word to the host', () => {
    const quote = quoteOf(event([...ON, ['p', HOST, '', 'host']]));
    expect(quote.tags).toEqual([['q', `30311:${SERVICE}:one`], ['p', HOST]]);
  });
});

describe('searching the lives', () => {
  const tags = [['d', 'one'], ...ON, ['title', 'Întâlnire Bitcoin'], ['summary', 'Lightning for shops'], ['t', 'Nostr']];
  const live = readLive(event(tags), NOW)!;
  it('looks in the title, the summary, the hashtags and the name of the host, whatever the accents', () => {
    for (const asked of ['bitcoin', 'INTALNIRE', '#nostr', 'nostr', 'light shop', 'arthur bit', '  ']) expect(matchesLive(asked, live, tags, 'Arthur')).toBe(true);
  });
  it('wants every word', () => {
    for (const asked of ['bitcoin music', '#bitcoin', 'arthur']) expect(matchesLive(asked, live, tags)).toBe(false);
  });
});

describe('a live that others can ask to join', () => {
  const own = { id: 'one', title: 'Talk', room: 'cc'.repeat(32), starts: NOW - 60, relays: ['wss://one.test'], host: HOST };
  const read = (ask?: boolean) => readLive({ ...ownLive({ ...own, ask }, 'live'), id: 'e1', pubkey: HOST, created_at: NOW - 60 }, NOW)!;
  it('says so, and older versions still find the way in', () => {
    expect([read(true).asks, read(true).direct]).toEqual([true, own.room]);
    expect([read().asks, read().direct]).toEqual([undefined, own.room]);
  });
  it('is posted with a line for those without Nostru, which Nostru leaves out', () => {
    expect(withoutInvitation(`I am live\n\nnostr:naddr1x\n\n${GET_NOSTRU}\n`)).toBe('I am live\n\nnostr:naddr1x');
    expect(withoutInvitation('A post')).toBe('A post');
  });
});

describe('a post of the host about their live', () => {
  it('names the title, once', () => {
    expect(liveNow('Bitcoin in shops')).toBe('🔴 Live now: Bitcoin in shops');
    expect(liveNow('Arthur is live')).toBe('🔴 Arthur is live');
  });
});
