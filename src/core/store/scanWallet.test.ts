import { beforeEach, describe, expect, it, vi } from 'vitest';
import { loadScanWallet, saveScanWallet } from './scanWallet';
import { moveSealed } from './reseal';
import { resolveScanKeys } from '../sp/scanKeys';

const store: Record<string, unknown> = {};
beforeEach(() => {
  for (const k of Object.keys(store)) delete store[k];
  vi.stubGlobal('chrome', { storage: { local: {
    get: async (k: string | string[]) => Object.fromEntries([k].flat().filter(x => x in store).map(x => [x, store[x]])),
    set: async (o: object) => { Object.assign(store, o); },
    remove: async (k: string | string[]) => { for (const x of [k].flat()) delete store[x]; },
  } } });
});

const ME = 'a'.repeat(64);
const KEY = '1'.repeat(64);
const APP = '2'.repeat(64);
const wallet = { scanPriv: '3'.repeat(64), spendPub: '02' + '4'.repeat(64) };

describe('the scan key of another wallet', () => {
  it('is encrypted, and opens only with the same secret', async () => {
    await saveScanWallet(ME, wallet, KEY);
    expect(JSON.stringify(store)).not.toContain(wallet.scanPriv);
    expect(await loadScanWallet(ME, KEY)).toEqual(wallet);
    expect(await loadScanWallet(ME, APP)).toBeNull();
    await saveScanWallet(ME, null, KEY);
    expect(store).toEqual({});
  });

  it('stays readable when the account moves to a signer app', async () => {
    await saveScanWallet(ME, wallet, KEY);
    await moveSealed(ME, KEY, APP);
    expect(await loadScanWallet(ME, APP)).toEqual(wallet);
    await moveSealed('b'.repeat(64), KEY, APP); // an account without one
    expect(Object.keys(store)).toHaveLength(1);
  });

  it('gives the helper program what it needs to search, and nothing to spend with', async () => {
    await saveScanWallet(ME, wallet, KEY);
    const keys = await resolveScanKeys('watched', KEY, ME);
    expect(keys).toEqual(wallet);
    expect(keys.spendPriv).toBeUndefined();
    await expect(resolveScanKeys('watched', APP, ME)).rejects.toThrow('No scan key');
  });
});
