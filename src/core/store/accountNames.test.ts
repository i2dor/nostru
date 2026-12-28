import { describe, it, expect, beforeEach, vi } from 'vitest';

// --- Chrome storage mock (shared by accountNames.ts -> accounts.ts) ---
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
import { saveAccountName, deleteAccountName, loadAccountNames, normalizeAccountName } from './accountNames';

beforeEach(() => {
  Object.keys(_store).forEach(k => { delete _store[k]; });
  vi.mocked(chrome.storage.local.get).mockClear();
  vi.mocked(chrome.storage.local.set).mockClear();
});

describe('saveAccountName', () => {
  it('password changed, then late name: ncryptsec stays the new one', async () => {
    await upsertAccount({ pubkey: 'aaa', ncryptsec: 'old-sec' }, true);
    await upsertAccount({ pubkey: 'aaa', ncryptsec: 'new-sec' }, false);
    await saveAccountName('aaa', 'Alice');

    // accounts key untouched by saveAccountName
    const data = _store['nostru:accounts'] as { accounts: Array<{ pubkey: string; ncryptsec: string }> };
    expect(data.accounts[0].ncryptsec).toBe('new-sec');

    // name saved to its own key
    const names = _store['nostru:accountNames'] as Record<string, string>;
    expect(names['aaa']).toBe('Alice');
  });

  it('account deleted, late name does not recreate the account', async () => {
    await upsertAccount({ pubkey: 'aaa', ncryptsec: 'sec' }, true);
    await removeAccount('aaa');
    await saveAccountName('aaa', 'Alice'); // arrives after deletion, must be ignored

    const data = _store['nostru:accounts'] as { accounts: Array<unknown> };
    expect(data.accounts).toHaveLength(0);

    const names = (_store['nostru:accountNames'] ?? {}) as Record<string, string>;
    expect(names['aaa']).toBeUndefined();
  });

  it('same name arrives twice: second call makes no additional storage write', async () => {
    await upsertAccount({ pubkey: 'aaa', ncryptsec: 'sec' }, true);
    await saveAccountName('aaa', 'Alice');
    vi.mocked(chrome.storage.local.set).mockClear();
    await saveAccountName('aaa', 'Alice');
    expect(vi.mocked(chrome.storage.local.set).mock.calls).toHaveLength(0);
  });

  it('two surfaces with different names: writes to nostru:accountNames only, nostru:accounts untouched', async () => {
    await upsertAccount({ pubkey: 'aaa', ncryptsec: 'sec' }, true);
    vi.mocked(chrome.storage.local.set).mockClear();

    // Surface A fires with "Ana", surface B fires with "Ana Maria"
    await saveAccountName('aaa', 'Ana');
    await saveAccountName('aaa', 'Ana Maria');

    const setCalls = vi.mocked(chrome.storage.local.set).mock.calls;
    expect(setCalls.length).toBeLessThanOrEqual(2);
    for (const [items] of setCalls) {
      expect(Object.keys(items as Record<string, unknown>)).not.toContain('nostru:accounts');
    }

    // Final stored name matches last write
    const names = await loadAccountNames();
    expect(names['aaa']).toBe('Ana Maria');

    // Calling again with same name: no additional write
    vi.mocked(chrome.storage.local.set).mockClear();
    await saveAccountName('aaa', 'Ana Maria');
    expect(vi.mocked(chrome.storage.local.set).mock.calls).toHaveLength(0);
  });
});

describe('normalizeAccountName', () => {
  it('uses displayName when it is a non-empty string', () => {
    expect(normalizeAccountName('Alice', 'Bob')).toBe('Alice');
  });

  it('falls back to name when displayName is a number', () => {
    expect(normalizeAccountName(42, 'Bob')).toBe('Bob');
  });

  it('falls back to name when displayName is an object', () => {
    expect(normalizeAccountName({ x: 1 }, 'Bob')).toBe('Bob');
  });

  it('returns null when both displayName and name are empty strings', () => {
    expect(normalizeAccountName('', '')).toBeNull();
  });

  it('returns null when displayName is only whitespace and name is only whitespace', () => {
    expect(normalizeAccountName('   ', '  ')).toBeNull();
  });

  it('falls back to name when displayName is an empty string', () => {
    expect(normalizeAccountName('', 'Bob')).toBe('Bob');
  });

  it('truncates to 40 characters', () => {
    const long = 'A'.repeat(50);
    expect(normalizeAccountName(long, 'x')).toBe('A'.repeat(40));
  });

  it('trims whitespace from displayName', () => {
    expect(normalizeAccountName('  Alice  ', 'Bob')).toBe('Alice');
  });
});

describe('deleteAccountName', () => {
  it('removes name when present', async () => {
    await upsertAccount({ pubkey: 'aaa', ncryptsec: 'sec' }, true);
    await saveAccountName('aaa', 'Alice');
    await deleteAccountName('aaa');
    const names = await loadAccountNames();
    expect(names['aaa']).toBeUndefined();
  });

  it('no write when name is already absent', async () => {
    vi.mocked(chrome.storage.local.set).mockClear();
    await deleteAccountName('nonexistent');
    expect(vi.mocked(chrome.storage.local.set).mock.calls).toHaveLength(0);
  });
});
