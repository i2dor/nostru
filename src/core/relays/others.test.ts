import { describe, expect, it, vi } from 'vitest';
import type NDK from '@nostr-dev-kit/ndk';

vi.mock('../events/fetch', () => ({ fetchLatestEvent: vi.fn(), onPublished: vi.fn() }));
vi.mock('../events/askRelay', () => ({ askRelay: vi.fn() }));

import { otherRelays, writesOf } from './others';

describe('otherRelays', () => {
  it('needs none for people who write to a relay of the user', () => {
    expect(otherRelays(new Map([['a', ['wss://Mine.test/']], ['b', []]]), ['wss://mine.test']).size).toBe(0);
  });

  it('takes the relay that most of the others share, and asks nobody twice', () => {
    const writes = new Map([
      ['a', ['wss://one.test', 'wss://both.test/']], ['b', ['wss://both.test']], ['c', ['wss://alone.test', 'wss://alone.test/']],
      ['d', ['wss://mine.test', 'wss://both.test']],
    ]);
    expect([...otherRelays(writes, ['wss://mine.test'])]).toEqual([
      ['wss://both.test/', ['a', 'b']],
      ['wss://alone.test', ['c']],
    ]);
  });

  it('keeps the number of connections small', () => {
    const writes = new Map(Array.from({ length: 40 }, (_, i) => [`p${i}`, [`wss://r${i}.test`]]));
    expect(otherRelays(writes, []).size).toBe(12);
  });
});

describe('writesOf', () => {
  it('leaves out addresses that are not safe to open', () => {
    const data = new Map([['a', { writeRelays: new Set(['wss://good.test/', 'ws://plain.test', 'wss://localhost']) }]]);
    const ndk = { outboxTracker: { data } } as unknown as NDK;
    expect([...writesOf(ndk, ['a', 'b'])]).toEqual([['a', ['wss://good.test']], ['b', []]]);
    expect([...writesOf({} as NDK, ['a'])]).toEqual([['a', []]]);
  });
});
