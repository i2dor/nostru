import { describe, it, expect, beforeEach, vi } from 'vitest';

// --- Chrome storage mock ---
const _store: Record<string, unknown> = {};

vi.stubGlobal('chrome', {
  storage: {
    local: {
      get: vi.fn((key: string) =>
        Promise.resolve(
          _store[key] !== undefined
            ? { [key]: JSON.parse(JSON.stringify(_store[key])) }
            : {},
        ),
      ),
      set: vi.fn((items: Record<string, unknown>) => {
        Object.assign(_store, items);
        return Promise.resolve();
      }),
    },
  },
});

import { upsertAccount, removeAccount } from './accounts';

beforeEach(() => {
  Object.keys(_store).forEach(k => { delete _store[k]; });
  vi.mocked(chrome.storage.local.get).mockClear();
  vi.mocked(chrome.storage.local.set).mockClear();
});

describe('upsertAccount - other accounts untouched', () => {
  it('inserting a new account does not modify other accounts', async () => {
    await upsertAccount({ pubkey: 'bbb', ncryptsec: 'bbb-secret' }, true);

    await upsertAccount({ pubkey: 'ccc', ncryptsec: 'ccc-secret' }, true);

    const data = _store['nostru:accounts'] as { accounts: Array<{ pubkey: string; ncryptsec: string }> };
    const bob = data.accounts.find(a => a.pubkey === 'bbb');
    expect(bob?.ncryptsec).toBe('bbb-secret');
  });

  it('only writes to nostru:accounts key (other storage keys untouched)', async () => {
    _store['nostru:paykey:bbb'] = 'paykey-data';
    _store['nostru:identityIndex:bbb'] = 42;

    await upsertAccount({ pubkey: 'bbb', ncryptsec: 'secret' }, true);

    // Other keys must be intact
    expect(_store['nostru:paykey:bbb']).toBe('paykey-data');
    expect(_store['nostru:identityIndex:bbb']).toBe(42);
    // chrome.storage.local.set must only be called with nostru:accounts
    const setCalls = vi.mocked(chrome.storage.local.set).mock.calls;
    for (const [items] of setCalls) {
      const keys = Object.keys(items as Record<string, unknown>);
      expect(keys).toEqual(['nostru:accounts']);
    }
  });
});

describe('upsertAccount - write failure', () => {
  it('leaves storage unchanged when the write throws', async () => {
    await upsertAccount({ pubkey: 'aaa', ncryptsec: 'aaa-secret' }, true);

    vi.mocked(chrome.storage.local.set).mockRejectedValueOnce(new Error('QuotaExceeded'));

    await expect(upsertAccount({ pubkey: 'aaa', ncryptsec: 'new-secret' }, false))
      .rejects.toThrow('QuotaExceeded');

    const data = _store['nostru:accounts'] as { accounts: Array<{ pubkey: string; ncryptsec: string }> };
    expect(data.accounts.find(a => a.pubkey === 'aaa')?.ncryptsec).toBe('aaa-secret');
  });
});

describe('removeAccount', () => {
  it('does not modify other accounts', async () => {
    await upsertAccount({ pubkey: 'aaa', ncryptsec: 'aaa-secret' }, true);
    await upsertAccount({ pubkey: 'bbb', ncryptsec: 'bbb-secret' }, false);

    await removeAccount('aaa');

    const data = _store['nostru:accounts'] as { accounts: Array<{ pubkey: string; ncryptsec: string }> };
    expect(data.accounts).toHaveLength(1);
    expect(data.accounts[0].pubkey).toBe('bbb');
    expect(data.accounts[0].ncryptsec).toBe('bbb-secret');
  });
});
