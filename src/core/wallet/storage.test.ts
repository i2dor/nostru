import { describe, it, expect, vi, beforeEach } from 'vitest';

let local: Record<string, unknown> = {};
let session: Record<string, unknown> = {};
const area = (data: () => Record<string, unknown>) => ({
  get: vi.fn(async (key: string) => (key in data() ? { [key]: data()[key] } : {})),
  set: vi.fn(async (items: Record<string, unknown>) => { Object.assign(data(), items); }),
  remove: vi.fn(async (key: string) => { delete data()[key]; }),
});
vi.stubGlobal('chrome', { storage: { local: area(() => local), session: area(() => session) } });

import { clearNwcUri, getNwcUri, setNwcUri } from './storage';

const [ME, OTHER] = ['a', 'b'].map(c => c.repeat(64));
const LINK = 'nostr+walletconnect://wallet?relay=wss%3A%2F%2Fr.example&secret=abc';
const unlock = (pubkey: string, digit = '1') => { session = { 'nostru:session': { pubkey, hex: digit.repeat(64) } }; };

beforeEach(() => { local = {}; session = {}; });

describe('wallet link', () => {
  it('is saved encrypted and comes back while the account is unlocked', async () => {
    unlock(ME);
    await setNwcUri(ME, LINK);
    expect(JSON.stringify(local).includes('secret')).toBe(false);
    expect(JSON.stringify(local).includes('walletconnect')).toBe(false);
    expect(await getNwcUri(ME)).toBe(LINK);
  });

  it('stays closed when locked, for another account, and with another key', async () => {
    unlock(ME);
    await setNwcUri(ME, LINK);
    session = {};
    expect(await getNwcUri(ME)).toBe(null);
    unlock(OTHER);
    expect(await getNwcUri(ME)).toBe(null);
    expect(await getNwcUri(OTHER)).toBe(null);
    unlock(ME, '2');
    expect(await getNwcUri(ME)).toBe(null);
  });

  it('encrypts a link that an older version saved as plain text', async () => {
    local = { [`nwcUri:${ME}`]: LINK };
    unlock(ME);
    expect(await getNwcUri(ME)).toBe(LINK);
    expect(JSON.stringify(local).includes('walletconnect')).toBe(false);
    expect(await getNwcUri(ME)).toBe(LINK);
  });

  it('is not saved while locked, and can be removed', async () => {
    await expect(setNwcUri(ME, LINK)).rejects.toThrow('Unlock');
    expect(local).toEqual({});
    unlock(ME);
    await setNwcUri(ME, LINK);
    await clearNwcUri(ME);
    expect(local).toEqual({});
  });
});
