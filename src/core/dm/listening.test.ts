import { beforeEach, describe, expect, it, vi } from 'vitest';

const { asked } = vi.hoisted(() => ({ asked: [] as string[] }));
vi.mock('./socket', () => ({ listenForWraps: (url: string) => { asked.push(url); return () => {}; } }));
vi.mock('../store/messages', () => ({ getMessageRelays: async () => ['wss://own.test', 'wss://seen.test', 'wss://box.test'] }));

import { followMessages } from './listening';

const [OWN, SEEN] = [{ url: 'wss://own.test/', authPolicy: () => true }, { url: 'wss://seen.test/' }];
const ndkWith = (relays: { url: string }[]) => ({
  subscribe: () => ({ on: () => {}, stop: () => {} }),
  pool: { relays: new Map(relays.map(relay => [relay.url, relay])) },
}) as unknown as Parameters<typeof followMessages>[0];

beforeEach(() => {
  asked.length = 0;
  vi.stubGlobal('chrome', { storage: { onChanged: { addListener: () => {}, removeListener: () => {} } } });
});

describe('followMessages', () => {
  it('asks the message relays itself, unless the shared connection signs in there', async () => {
    const stop = followMessages(ndkWith([OWN, SEEN]), 'me', new Uint8Array(32), { onWrap: () => {}, onOld: () => {} });
    await vi.waitFor(() => expect(asked).toEqual(['wss://seen.test', 'wss://box.test']));
    stop();
  });
});
