import { describe, expect, it, vi } from 'vitest';
import type NDK from '@nostr-dev-kit/ndk';
import { NDKRelaySet } from '@nostr-dev-kit/ndk';
import { findPost, namedRelays } from './find';

const [ID, ANA] = ['1', 'a'].map(c => c.repeat(64));

function asked(there: (call: number) => boolean) {
  vi.spyOn(NDKRelaySet, 'fromRelayUrls').mockImplementation(urls => [...urls] as unknown as NDKRelaySet);
  const calls: unknown[][] = [];
  const ndk = { fetchEvent: async (...call: unknown[]) => { calls.push(call); return there(calls.length) ? { id: ID } : null; } } as unknown as NDK;
  return { ndk, calls };
}

describe('a post that a link names', () => {
  it('is looked for at the relays of the link only when nobody else has it', async () => {
    const near = asked(call => call === 1);
    expect(await findPost(near.ndk, { id: ID, author: ANA }, ['wss://far.example.com'])).toEqual({ id: ID });
    expect(near.calls).toEqual([[{ ids: [ID] }]]);

    const far = asked(call => call === 3);
    expect(await findPost(far.ndk, { id: ID, author: ANA }, ['wss://far.example.com'])).toEqual({ id: ID });
    expect(far.calls).toEqual([[{ ids: [ID] }], [{ ids: [ID], authors: [ANA] }], [{ ids: [ID] }, undefined, ['wss://far.example.com']]]);

    const article = asked(call => call === 2);
    await findPost(article.ndk, { kind: 30023, pubkey: ANA, identifier: 'x' }, ['wss://far.example.com']);
    expect(article.calls[1]).toEqual([{ kinds: [30023], authors: [ANA], '#d': ['x'] }, undefined, ['wss://far.example.com']]);

    const nowhere = asked(() => false);
    expect(await findPost(nowhere.ndk, { id: ID })).toBeNull();
    expect(nowhere.calls).toHaveLength(1);
  });

  it('is looked for only at the relays of the user when it stands in a private message', async () => {
    const { ndk, calls } = asked(() => false);
    (ndk as unknown as { explicitRelayUrls: string[] }).explicitRelayUrls = ['wss://own.example.com'];
    for (const wanted of [{ id: ID, author: ANA }, { kind: 30023, pubkey: ANA, identifier: 'x' }]) expect(await findPost(ndk, wanted, ['wss://spy.example.com'], true)).toBeNull();
    expect(calls.map(call => call[2])).toEqual([['wss://own.example.com'], ['wss://own.example.com']]);
  });

  it('asks at most two, and never one in the own network', () => {
    expect(namedRelays(['ws://a.example.com', 'wss://localhost', 'wss://192.168.1.1', 'wss://b.example.com/', 'wss://b.example.com', 'wss://c.example.com', 'wss://d.example.com'])).toEqual(['wss://b.example.com', 'wss://c.example.com']);
    expect(namedRelays()).toEqual([]);
  });
});
