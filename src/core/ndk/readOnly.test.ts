import { describe, expect, it, vi } from 'vitest';
import type NDK from '@nostr-dev-kit/ndk';
import { keepReadOnly } from './readOnly';

type Relay = { url: string; publish: (event: { kind: number }, ms?: number) => Promise<boolean> };

describe('a relay with W off', () => {
  it('gets no posts, whenever it was connected, until W is on again', async () => {
    const sent: string[] = [];
    const relay = (url: string): Relay => ({ url, publish: vi.fn(async ({ kind }: { kind: number }) => { sent.push(`${url} ${kind}`); return true; }) });
    const relays = new Map([['wss://a.test/', relay('wss://a.test/')]]);
    const ndk = { pool: { relays, addRelay: (r: Relay) => { relays.set(r.url, r); } } } as unknown as NDK;
    const take = keepReadOnly(ndk, [{ url: 'wss://A.test', read: true, write: false }, { url: 'wss://b.test', read: true, write: true }]);
    (ndk.pool as unknown as { addRelay: (r: Relay) => void }).addRelay(relay('wss://b.test/'));
    const all = async (kind: number) => { const answers = []; for (const r of relays.values()) answers.push(await r.publish({ kind })); return answers; };
    expect(await all(1)).toEqual([false, true]);
    expect(sent).toEqual(['wss://b.test/ 1']);
    expect(await all(5)).toEqual([true, true]);
    take([{ url: 'wss://a.test/', read: true, write: true }, { url: 'wss://b.test', read: true, write: false }]);
    expect(await all(1)).toEqual([true, false]);
  });
});
