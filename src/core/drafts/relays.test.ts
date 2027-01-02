import { beforeEach, expect, it, vi } from 'vitest';
import type NDK from '@nostr-dev-kit/ndk';
import { NDKEvent, NDKRelaySet } from '@nostr-dev-kit/ndk';

const answer = vi.hoisted(() => ({ found: {} as object, items: null as string[][] | null }));
vi.mock('../events/fetch', () => ({ fetchLatestEvent: async () => answer.found }));
vi.mock('../events/publish', () => ({ sendTo: vi.fn() }));
vi.mock('../events/privateItems', () => ({ readPrivateItems: async () => { if (!answer.items) throw new Error('closed'); return answer.items; } }));
vi.mock('../store/relays', () => ({ getSavedRelays: async () => [{ url: 'wss://public.test', read: true, write: true }, { url: 'wss://read.test', read: true, write: false }] }));
import { draftRelays, forgetCopies } from './relays';

const ask = () => draftRelays({} as NDK, 'a'.repeat(64));
beforeEach(() => { answer.found = { status: 'found', event: { content: 'x' } }; answer.items = []; });

it('takes the private relays, and the usual ones only when there is no such list', async () => {
  answer.items = [['relay', 'wss://mine.example.com'], ['relay', 'ws://10.0.0.1']];
  expect(await ask()).toEqual(['wss://mine.example.com']);
  answer.items = [];
  expect(await ask()).toEqual(['wss://public.test']);
  answer.found = { status: 'not_found' };
  expect(await ask()).toEqual(['wss://public.test']);
});

it('sends nothing to the usual ones when it cannot tell', async () => {
  answer.items = [['relay', 'ws://10.0.0.1']];
  await expect(ask()).rejects.toThrow('cannot reach the private relays');
  answer.items = null;
  await expect(ask()).rejects.toThrow('could not be read');
  answer.found = { status: 'uncertain' };
  await expect(ask()).rejects.toThrow('Too few');
});

it('says which relays did not take the request to delete', async () => {
  const publish = vi.spyOn(NDKEvent.prototype, 'publish').mockResolvedValue(new Set([{ url: 'wss://one.test/' }]) as never);
  vi.spyOn(NDKEvent.prototype, 'sign').mockResolvedValue('');
  vi.spyOn(NDKRelaySet, 'fromRelayUrls').mockReturnValue({} as never);
  expect(await forgetCopies({} as NDK, ['31234:a:x'], ['wss://one.test', 'wss://two.test'])).toEqual(['wss://two.test']);
  expect(await forgetCopies({} as NDK, [], ['wss://one.test'])).toEqual([]);
  expect(publish).toHaveBeenCalledTimes(1);
  publish.mockRejectedValue(new Error('none'));
  await expect(forgetCopies({} as NDK, ['31234:a:x'], ['wss://one.test'])).rejects.toThrow('No relay took it');
});
