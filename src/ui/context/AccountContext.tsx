import { createContext, useContext, useEffect, useReducer, useCallback, useState, type ReactNode } from 'react';
import {
  bytesToHex,
  decryptKey,
  derivePubkey,
  isNcryptsec,
  encodePubkey,
  encodePrivkey,
  parsePrivkey,
  buildEncryptedAccount,
  reEncryptVerified,
} from '../../core/keys';
import {
  loadAccounts,
  upsertAccount,
  removeAccount,
  setActiveAccount,
  loadAccountNames,
  deleteAccountName,
  type Account,
  type AccountNames,
  type AccountsStore,
} from '../../core/store';
import { runMigrationIfNeeded } from '../../core/store/migration';
import { markNewAccount } from '../../core/store/newAccount';

const SESSION_STORAGE_KEY = 'nostru:session';
const ACCOUNTS_KEY = 'nostru:accounts';
const NAMES_KEY = 'nostru:accountNames';

function hexToBytes(hex: string): Uint8Array {
  const bytes = new Uint8Array(hex.length / 2);
  for (let i = 0; i < hex.length; i += 2) {
    bytes[i / 2] = parseInt(hex.slice(i, i + 2), 16);
  }
  return bytes;
}

async function saveSession(pubkey: string, privkey: Uint8Array): Promise<void> {
  await chrome.storage.session.set({ [SESSION_STORAGE_KEY]: { pubkey, hex: bytesToHex(privkey) } });
}

async function clearSession(): Promise<void> {
  await chrome.storage.session.remove(SESSION_STORAGE_KEY);
}

export async function deleteAccountEffects(pubkey: string, isActive: boolean): Promise<void> {
  if (isActive) await clearSession();
  await removeAccount(pubkey);
  await deleteAccountName(pubkey);
  const perAccountKeys = [
    'mutes', 'blocks', 'bookmarks', 'pins', 'nwcUri', 'notif_last_seen', 'composer_draft', 'wot', 'nip07Permissions', 'deletedNotes',
  ].map(k => `${k}:${pubkey}`);
  await chrome.storage.local.remove(perAccountKeys);
}

async function restoreSession(): Promise<{ pubkey: string; privkey: Uint8Array } | null> {
  const result = await chrome.storage.session.get(SESSION_STORAGE_KEY);
  const cached = result[SESSION_STORAGE_KEY] as { pubkey: string; hex: string } | undefined;
  if (!cached) return null;
  return { pubkey: cached.pubkey, privkey: hexToBytes(cached.hex) };
}

// --- state ---

type Session =
  | { status: 'loading' }
  | { status: 'onboarding' }
  | { status: 'locked'; account: Account; allAccounts: Account[] }
  | { status: 'unlocked'; account: Account; allAccounts: Account[]; privkey: Uint8Array };

type Action =
  | { type: 'LOADED'; store: AccountsStore }
  | { type: 'UNLOCKED'; privkey: Uint8Array }
  | { type: 'LOCKED' }
  | { type: 'STORE_UPDATED'; store: AccountsStore };

function activeAccount(store: AccountsStore): Account | undefined {
  return store.accounts.find(a => a.pubkey === store.activeId) ?? store.accounts[0];
}

export function accountReducer(state: Session, action: Action): Session {
  switch (action.type) {
    case 'LOADED': {
      if (action.store.accounts.length === 0) return { status: 'onboarding' };
      const account = activeAccount(action.store)!;
      return { status: 'locked', account, allAccounts: action.store.accounts };
    }
    case 'STORE_UPDATED': {
      if (action.store.accounts.length === 0) return { status: 'onboarding' };
      const account = activeAccount(action.store)!;
      if (state.status === 'unlocked' && state.account.pubkey === account.pubkey) {
        return { ...state, account, allAccounts: action.store.accounts };
      }
      return { status: 'locked', account, allAccounts: action.store.accounts };
    }
    case 'UNLOCKED': {
      if (state.status !== 'locked') return state;
      return { status: 'unlocked', account: state.account, allAccounts: state.allAccounts, privkey: action.privkey };
    }
    case 'LOCKED': {
      if (state.status !== 'unlocked') return state;
      return { status: 'locked', account: state.account, allAccounts: state.allAccounts };
    }
  }
}

// --- context ---

interface AccountContextValue {
  session: Session;
  accountNames: AccountNames;
  unlock: (password: string) => Promise<void>;
  lock: () => void;
  createAccount: (privkey: Uint8Array, password: string) => Promise<void>;
  importKey: (input: string, password: string) => Promise<void>;
  restoreAccount: (pubkey: string, ncryptsec: string, privkey: Uint8Array) => Promise<void>;
  switchAccount: (pubkey: string) => Promise<void>;
  deleteAccount: (pubkey: string) => Promise<void>;
  changePassword: (oldPassword: string, newPassword: string) => Promise<void>;
  revealNsec: (password: string) => Promise<string>;
  exportNcryptsec: (password: string) => Promise<string>;
}

const Ctx = createContext<AccountContextValue | null>(null);

export function AccountProvider({ children }: { children: ReactNode }) {
  const [session, dispatch] = useReducer(accountReducer, { status: 'loading' });
  const [accountNames, setAccountNames] = useState<AccountNames>({});

  useEffect(() => {
    (async () => {
      const [store, cached, names] = await Promise.all([loadAccounts(), restoreSession(), loadAccountNames()]);
      const activePk = activeAccount(store)?.pubkey ?? null;
      await runMigrationIfNeeded(activePk);
      dispatch({ type: 'LOADED', store });
      setAccountNames(names);
      if (cached) {
        const account = activeAccount(store);
        if (account && account.pubkey === cached.pubkey) {
          dispatch({ type: 'UNLOCKED', privkey: cached.privkey });
        }
      }
    })();
  }, []);

  // Cross-surface sync: propagate account changes and lock events across
  // side panel / new-tab instances via chrome.storage.onChanged.
  useEffect(() => {
    const listener = (
      changes: { [key: string]: chrome.storage.StorageChange },
      areaName: string,
    ) => {
      if (areaName === 'local' && changes[ACCOUNTS_KEY]) {
        loadAccounts().then(store => dispatch({ type: 'STORE_UPDATED', store }));
      }
      if (areaName === 'local' && changes[NAMES_KEY]) {
        loadAccountNames().then(setAccountNames);
      }
      if (areaName === 'session' && changes[SESSION_STORAGE_KEY]) {
        if (!changes[SESSION_STORAGE_KEY].newValue) {
          dispatch({ type: 'LOCKED' });
        }
      }
    };
    chrome.storage.onChanged.addListener(listener);
    return () => chrome.storage.onChanged.removeListener(listener);
  }, []);

  const unlock = useCallback(async (password: string) => {
    if (session.status !== 'locked') return;
    const privkey = decryptKey(session.account.ncryptsec, password);
    await saveSession(session.account.pubkey, privkey);
    dispatch({ type: 'UNLOCKED', privkey });
  }, [session]);

  const lock = useCallback(() => {
    void clearSession();
    dispatch({ type: 'LOCKED' });
  }, []);

  // Accepts the pre-generated keypair so the saved key is always the displayed key.
  const createAccount = useCallback(async (privkey: Uint8Array, password: string) => {
    const { pubkey, ncryptsec } = buildEncryptedAccount(privkey, password);
    const store = await upsertAccount({ pubkey, ncryptsec }, true);
    await markNewAccount(pubkey);
    dispatch({ type: 'STORE_UPDATED', store });
    await saveSession(pubkey, privkey);
    await runMigrationIfNeeded(pubkey);
    dispatch({ type: 'UNLOCKED', privkey });
  }, []);

  const importKey = useCallback(async (input: string, password: string) => {
    const trimmed = input.trim();
    let privkey: Uint8Array;
    let pubkey: string;
    let ncryptsec: string;

    if (isNcryptsec(trimmed)) {
      try {
        privkey = decryptKey(trimmed, password);
      } catch (e) {
        throw new Error(e instanceof Error && e.message === 'invalid tag' ? 'Wrong password' : 'Import failed');
      }
      pubkey = derivePubkey(privkey);
      ncryptsec = trimmed;
    } else {
      privkey = parsePrivkey(trimmed);
      const built = buildEncryptedAccount(privkey, password);
      pubkey = built.pubkey;
      ncryptsec = built.ncryptsec;
    }

    const store = await upsertAccount({ pubkey, ncryptsec }, true);
    dispatch({ type: 'STORE_UPDATED', store });
    await saveSession(pubkey, privkey);
    await runMigrationIfNeeded(pubkey);
    dispatch({ type: 'UNLOCKED', privkey });
  }, []);

  // Saves a pre-computed {pubkey, ncryptsec} (produced by verifyAndReimport) and unlocks the session.
  const restoreAccount = useCallback(async (pubkey: string, ncryptsec: string, privkey: Uint8Array) => {
    const account: Account = { pubkey, ncryptsec };
    const store = await upsertAccount(account, true);
    dispatch({ type: 'STORE_UPDATED', store });
    await saveSession(pubkey, privkey);
    await runMigrationIfNeeded(pubkey);
    dispatch({ type: 'UNLOCKED', privkey });
  }, []);

  const switchAccount = useCallback(async (pubkey: string) => {
    if (session.status === 'unlocked' && session.account.pubkey === pubkey) return;
    await clearSession();
    const store = await setActiveAccount(pubkey);
    dispatch({ type: 'STORE_UPDATED', store });
  }, [session]);

  const deleteAccount = useCallback(async (pubkey: string) => {
    const isActive =
      (session.status === 'locked' || session.status === 'unlocked') &&
      session.account.pubkey === pubkey;
    await deleteAccountEffects(pubkey, isActive);
    const store = await loadAccounts();
    dispatch({ type: 'STORE_UPDATED', store });
  }, [session]);

  const changePassword = useCallback(async (oldPassword: string, newPassword: string) => {
    if (session.status !== 'unlocked') throw new Error('Account not unlocked');
    const newNcryptsec = reEncryptVerified(session.account.ncryptsec, oldPassword, newPassword, session.account.pubkey);
    const store = await upsertAccount({ pubkey: session.account.pubkey, ncryptsec: newNcryptsec }, false);
    dispatch({ type: 'STORE_UPDATED', store });
  }, [session]);

  const revealNsec = useCallback(async (password: string): Promise<string> => {
    if (session.status !== 'unlocked') throw new Error('Account not unlocked');
    decryptKey(session.account.ncryptsec, password); // verify password
    return encodePrivkey(session.privkey);
  }, [session]);

  const exportNcryptsec = useCallback(async (password: string): Promise<string> => {
    if (session.status !== 'unlocked') throw new Error('Account not unlocked');
    decryptKey(session.account.ncryptsec, password); // verify password
    return session.account.ncryptsec;
  }, [session]);

  return (
    <Ctx.Provider value={{ session, accountNames, unlock, lock, createAccount, importKey, restoreAccount, switchAccount, deleteAccount, changePassword, revealNsec, exportNcryptsec }}>
      {children}
    </Ctx.Provider>
  );
}

export function useAccount(): AccountContextValue {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error('useAccount must be used inside AccountProvider');
  return ctx;
}

export function useNpub(): string | null {
  const { session } = useAccount();
  if (session.status !== 'locked' && session.status !== 'unlocked') return null;
  return encodePubkey(session.account.pubkey);
}

export function usePrivkey(): Uint8Array | null {
  const { session } = useAccount();
  if (session.status !== 'unlocked') return null;
  return session.privkey;
}

export { bytesToHex };
