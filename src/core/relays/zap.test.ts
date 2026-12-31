import { describe, it, expect, vi } from 'vitest';

vi.mock('./own', () => ({ findRelayList: vi.fn() }));

import type NDK from '@nostr-dev-kit/ndk';
import { DEFAULT_RELAYS } from '../ndk/config';
import { findRelayList } from './own';
import { relaysOf, zapRelays } from './zap';

const reads = (...names: string[]) => names.map(name => ({ url: `wss://${name}.test`, read: true, write: false }));

describe('zapRelays', () => {
  it('sends the receipt where I read and where the other person reads, once each', () => {
    const mine = [...reads('a', 'b'), { url: 'wss://out.test', read: false, write: true }];
    expect(zapRelays(mine, [{ url: 'wss://B.test/', read: true, write: true }, ...reads('c')])).toEqual(['wss://a.test', 'wss://b.test', 'wss://c.test']);
  });

  it('starts with the relays of a live, where its viewers look', () => {
    expect(zapRelays(reads('a'), reads('b'), ['wss://live.test', 'wss://a.test'])).toEqual(['wss://live.test', 'wss://a.test', 'wss://b.test']);
  });

  it('names at most four from each side', () => {
    expect(zapRelays(reads('a', 'b', 'c', 'd', 'e'), reads('f', 'g', 'h', 'i', 'j'))).toEqual(
      ['a', 'b', 'c', 'd', 'f', 'g', 'h', 'i'].map(name => `wss://${name}.test`));
  });

  it('never names a relay on the own computer or network', () => {
    expect(zapRelays([{ url: 'ws://localhost:7777', read: true, write: true }, ...reads('a')], [])).toEqual(['wss://a.test']);
    expect(zapRelays([{ url: 'wss://192.168.1.5', read: true, write: true }], [])).toEqual([...DEFAULT_RELAYS]);
  });
});

describe('relaysOf', () => {
  it('goes on without a list when there is none', async () => {
    for (const answer of ['none', 'uncertain'] as const) {
      vi.mocked(findRelayList).mockResolvedValueOnce(answer);
      expect(await relaysOf({} as NDK, 'x')).toEqual([]);
    }
    vi.mocked(findRelayList).mockRejectedValueOnce(new Error('down'));
    expect(await relaysOf({} as NDK, 'x')).toEqual([]);
  });
});
