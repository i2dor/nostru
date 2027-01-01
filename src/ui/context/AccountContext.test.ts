import { describe, it, expect, vi, beforeEach } from 'vitest';

vi.mock('../../core/store', async (importOriginal) => {
  const orig = await importOriginal<typeof import('../../core/store')>();
  return {
    ...orig,
    removeAccount: vi.fn(async () => ({ accounts: [], activeId: null })),
    deleteAccountName: vi.fn(async () => {}),
    loadAccounts: vi.fn(async () => ({ accounts: [], activeId: null })),
  };
});

import { accountReducer, deleteAccountEffects } from './AccountContext';
import { removeAccount, deleteAccountName } from '../../core/store';

const sessionRemoveMock = vi.fn(async (..._keys: unknown[]) => {});
const localRemoveMock = vi.fn(async () => {});
vi.stubGlobal('chrome', {
  storage: {
    session: { remove: sessionRemoveMock },
    local: { remove: localRemoveMock },
  },
});

describe('[2d-08] deleteAccountEffects ordering', () => {
  const PUB = 'ab'.repeat(32);

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('[2d-08] session cleared first (before removeAccount)', async () => {
    const callOrder: string[] = [];
    sessionRemoveMock.mockImplementation(async () => { callOrder.push('session'); });
    vi.mocked(removeAccount).mockImplementation(async () => { callOrder.push('removeAccount'); return { accounts: [], activeId: null }; });
    vi.mocked(deleteAccountName).mockImplementation(async () => { callOrder.push('deleteAccountName'); });
    localRemoveMock.mockImplementation(async () => { callOrder.push('local'); });

    await deleteAccountEffects(PUB, true);

    expect(callOrder[0]).toBe('session');
    expect(callOrder[1]).toBe('removeAccount');
    expect(callOrder[2]).toBe('deleteAccountName');
    expect(callOrder[3]).toBe('local');
  });

  it('[2d-08] account data removed: removeAccount and deleteAccountName called with pubkey', async () => {
    await deleteAccountEffects(PUB, true);
    expect(vi.mocked(removeAccount)).toHaveBeenCalledWith(PUB);
    expect(vi.mocked(deleteAccountName)).toHaveBeenCalledWith(PUB);
  });

  it('[2d-08] nostru:paykey and identityIndex keys are NOT in removed local keys', async () => {
    await deleteAccountEffects(PUB, true);
    const calls = localRemoveMock.mock.calls as unknown as [string[]][];
    const removedKeys = calls[0][0];
    expect(removedKeys.some(k => k.startsWith('nostru:paykey'))).toBe(false);
    expect(removedKeys.some(k => k.startsWith('identityIndex'))).toBe(false);
  });

  it('[2d-08] per-account keys ARE removed: mutes, blocks, bookmarks', async () => {
    await deleteAccountEffects(PUB, true);
    const calls = localRemoveMock.mock.calls as unknown as [string[]][];
    const removedKeys = calls[0][0];
    expect(removedKeys).toContain(`mutes:${PUB}`);
    expect(removedKeys).toContain(`blocks:${PUB}`);
    expect(removedKeys).toContain(`bookmarks:${PUB}`);
  });

  it('[2d-08] session not cleared when isActive=false', async () => {
    await deleteAccountEffects(PUB, false);
    expect(sessionRemoveMock.mock.calls).toEqual([[`nostru:lastFeed:${PUB}`]]); // only what was kept of its feed
  });
});

const MOCK_PRIVKEY = new Uint8Array(32).fill(1);

const ACCOUNT_A = { pubkey: 'a'.repeat(64), ncryptsec: 'ncryptsec1test' };
const ACCOUNT_B = { pubkey: 'b'.repeat(64), ncryptsec: 'ncryptsec1test2' };
const ALL = [ACCOUNT_A, ACCOUNT_B];

const LOCKED_A = { status: 'locked' as const, account: ACCOUNT_A, allAccounts: ALL };
const UNLOCKED_A = { status: 'unlocked' as const, account: ACCOUNT_A, allAccounts: ALL, privkey: MOCK_PRIVKEY };

describe('accountReducer', () => {
  it('LOADED with no accounts -> onboarding', () => {
    const next = accountReducer({ status: 'loading' }, { type: 'LOADED', store: { accounts: [], activeId: null } });
    expect(next.status).toBe('onboarding');
  });

  it('LOADED with accounts -> locked on active account', () => {
    const next = accountReducer({ status: 'loading' }, { type: 'LOADED', store: { accounts: ALL, activeId: ACCOUNT_B.pubkey } });
    expect(next.status).toBe('locked');
    if (next.status === 'locked') expect(next.account.pubkey).toBe(ACCOUNT_B.pubkey);
  });

  it('UNLOCKED from locked -> unlocked', () => {
    const next = accountReducer(LOCKED_A, { type: 'UNLOCKED', privkey: MOCK_PRIVKEY });
    expect(next.status).toBe('unlocked');
    if (next.status === 'unlocked') expect(next.privkey).toBe(MOCK_PRIVKEY);
  });

  it('UNLOCKED from non-locked state -> no change', () => {
    const state = { status: 'onboarding' as const };
    expect(accountReducer(state, { type: 'UNLOCKED', privkey: MOCK_PRIVKEY })).toBe(state);
  });

  it('LOCKED from unlocked -> locked', () => {
    const next = accountReducer(UNLOCKED_A, { type: 'LOCKED' });
    expect(next.status).toBe('locked');
  });

  it('LOCKED from non-unlocked state -> no change', () => {
    expect(accountReducer(LOCKED_A, { type: 'LOCKED' })).toBe(LOCKED_A);
  });

  it('STORE_UPDATED preserves unlocked status when same account stays active', () => {
    const next = accountReducer(UNLOCKED_A, { type: 'STORE_UPDATED', store: { accounts: ALL, activeId: ACCOUNT_A.pubkey } });
    expect(next.status).toBe('unlocked');
    if (next.status === 'unlocked') expect(next.privkey).toBe(MOCK_PRIVKEY);
  });

  it('STORE_UPDATED reverts to locked when active account changes', () => {
    const next = accountReducer(UNLOCKED_A, { type: 'STORE_UPDATED', store: { accounts: ALL, activeId: ACCOUNT_B.pubkey } });
    expect(next.status).toBe('locked');
    if (next.status === 'locked') expect(next.account.pubkey).toBe(ACCOUNT_B.pubkey);
  });

  // B: creating a new account from a locked state preserves the old account unchanged
  it('STORE_UPDATED with new account preserves old account data', () => {
    const newAccount = { pubkey: 'c'.repeat(64), ncryptsec: 'ncryptsec1new' };
    const store = { accounts: [ACCOUNT_A, ACCOUNT_B, newAccount], activeId: newAccount.pubkey };
    const next = accountReducer(LOCKED_A, { type: 'STORE_UPDATED', store });
    expect(next.status).toBe('locked');
    if (next.status === 'locked') {
      expect(next.allAccounts).toHaveLength(3);
      const preserved = next.allAccounts.find(a => a.pubkey === ACCOUNT_A.pubkey);
      expect(preserved?.ncryptsec).toBe(ACCOUNT_A.ncryptsec);
      const preservedB = next.allAccounts.find(a => a.pubkey === ACCOUNT_B.pubkey);
      expect(preservedB?.ncryptsec).toBe(ACCOUNT_B.ncryptsec);
    }
  });

  // C: LOCKED action clears unlocked state (triggered by deleteAccount or cross-surface lock)
  it('STORE_UPDATED with zero accounts -> onboarding (after deleteAccount)', () => {
    const next = accountReducer(UNLOCKED_A, { type: 'STORE_UPDATED', store: { accounts: [], activeId: null } });
    expect(next.status).toBe('onboarding');
  });

  // C: LOCKED must clear privkey from state so the other surface cannot access the key
  it('LOCKED clears privkey from state', () => {
    const next = accountReducer(UNLOCKED_A, { type: 'LOCKED' });
    expect(next.status).toBe('locked');
    expect('privkey' in next).toBe(false);
  });

  // C: deleteAccount on active account -> STORE_UPDATED with that account removed
  it('STORE_UPDATED with removed active account -> locks on first remaining account', () => {
    const store = { accounts: [ACCOUNT_B], activeId: ACCOUNT_B.pubkey };
    const next = accountReducer(UNLOCKED_A, { type: 'STORE_UPDATED', store });
    expect(next.status).toBe('locked');
    if (next.status === 'locked') {
      expect(next.account.pubkey).toBe(ACCOUNT_B.pubkey);
      expect('privkey' in next).toBe(false);
    }
  });
});

describe('an account whose key is in a signer app', () => {
  const info = { signer: 'cd'.repeat(32), relays: ['wss://r.example'] };
  const remoteA = { ...ACCOUNT_A, remote: info };
  const clientKey = new Uint8Array(32).fill(7);
  const locked = { status: 'locked' as const, account: remoteA, allAccounts: [remoteA] };

  it('unlocks with no account key, only with the key for talking to the app', () => {
    const next = accountReducer(locked, { type: 'UNLOCKED', privkey: clientKey });
    expect(next.status === 'unlocked' && next.privkey).toBe(null);
    expect(next.status === 'unlocked' && 'clientKey' in next && next.clientKey).toBe(clientKey);
  });

  it('is opened again after its secret key is imported', () => {
    const open = accountReducer(locked, { type: 'UNLOCKED', privkey: clientKey });
    const store = { accounts: [ACCOUNT_A], activeId: ACCOUNT_A.pubkey };
    const next = accountReducer(open, { type: 'STORE_UPDATED', store });
    expect(next.status).toBe('locked');
    const key = new Uint8Array(32).fill(9);
    const imported = accountReducer(next, { type: 'UNLOCKED', privkey: key });
    expect(imported.status === 'unlocked' && imported.privkey).toBe(key);
  });
});
