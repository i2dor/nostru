import { beforeEach, describe, expect, it, vi } from 'vitest';
import { getDrafts, putDraft, type Draft } from './drafts';
import { acceptPeople, getDmPeople } from './dmPeople';
import { loadScanWallet, saveScanWallet } from './scanWallet';
import { getNwcUri, setNwcUri } from '../wallet/storage';
import { hasSealed, moveSealed } from './reseal';

const [ME, KEY, APP, OTHER] = ['a', '1', '2', '3'].map(c => c.repeat(64));
const local: Record<string, unknown> = {};
let session: Record<string, unknown> = {};
const area = (store: () => Record<string, unknown>) => ({
  get: async (k: string | string[]) => Object.fromEntries([k].flat().filter(x => x in store()).map(x => [x, store()[x]])),
  set: async (o: object) => { Object.assign(store(), o); },
  remove: async (k: string | string[]) => { for (const x of [k].flat()) delete store()[x]; },
});
const open = (hex: string) => { session = { 'nostru:session': { pubkey: ME, clientHex: hex } }; };
beforeEach(() => {
  for (const k of Object.keys(local)) delete local[k];
  open(KEY);
  vi.stubGlobal('chrome', { storage: { local: area(() => local), session: area(() => session) } });
  vi.stubGlobal('navigator', { locks: { request: (_: string, work: () => unknown) => work() } });
});

const draft = { id: 'a', at: 1, text: 'not yet', pictures: [] } as Draft;
const wallet = { scanPriv: '4'.repeat(64), spendPub: '02' + '5'.repeat(64) };
const link = 'nostr+walletconnect://x?relay=wss://r.test&secret=s';

describe('moveSealed', () => {
  it('takes drafts, people, the scan key and the wallet link to the new key', async () => {
    expect(await hasSealed(ME)).toBe(false);
    await putDraft(ME, KEY, draft);
    await acceptPeople(ME, KEY, [OTHER]);
    await saveScanWallet(ME, wallet, KEY);
    await setNwcUri(ME, link);
    expect(await hasSealed(ME)).toBe(true);
    await moveSealed(ME, KEY, APP);
    open(APP);
    expect(await getDrafts(ME, APP)).toEqual([draft]);
    expect((await getDmPeople(ME, APP)).accepted).toHaveLength(1);
    expect(await loadScanWallet(ME, APP)).toEqual(wallet);
    expect(await getNwcUri(ME)).toBe(link);
    expect(await getDrafts(ME, KEY)).toEqual([]);
  });

  it('leaves what the old key does not open', async () => {
    await putDraft(ME, KEY, draft);
    const before = { ...local };
    await moveSealed(ME, OTHER, APP);
    await moveSealed(ME, KEY, KEY);
    expect(local).toEqual(before);
    expect(await getDrafts(ME, KEY)).toEqual([draft]);
  });
});
