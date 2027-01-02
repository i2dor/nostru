import { createContext, useContext, useEffect, useMemo, useReducer, useCallback, useRef, useState, type ReactNode } from 'react';
import {
  bytesToHex,
  decryptKey,
  encryptKey,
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
  type RemoteInfo,
} from '../../core/store';
import { runMigrationIfNeeded } from '../../core/store/migration';
import { forgetTranslations } from '../../core/translate/translate';
import { READERS_KEY, SESSION_KEY, endSession } from '../../core/keys/session';
import { markNewAccount } from '../../core/store/newAccount';
import type { RemoteSession } from '../../core/remote/signer';
import { getNwcUri } from '../../core/wallet/storage';
import { hasSealed, moveSealed } from '../../core/store/reseal';
import { asideKey } from '../../core/store/sealedStore';
import { dropAllPictures } from '../../core/store/draftPictures';

const ACCOUNTS_KEY = 'nostru:accounts';
const NAMES_KEY = 'nostru:accountNames';

function hexToBytes(hex: string): Uint8Array {
  const bytes = new Uint8Array(hex.length / 2);
  for (let i = 0; i < hex.length; i += 2) {
    bytes[i / 2] = parseInt(hex.slice(i, i + 2), 16);
  }
  return bytes;
}

// With a signer app the key goes under another name, so that nothing can take it for the account's own
async function saveSession(pubkey: string, key: Uint8Array, remote?: RemoteInfo): Promise<void> {
  const hex = bytesToHex(key);
  await chrome.storage.session.remove(READERS_KEY); // a yes to a website never outlasts the lock
  await chrome.storage.session.set({ [SESSION_KEY]: remote ? { pubkey, clientHex: hex, remote } : { pubkey, hex } });
}

export async function deleteAccountEffects(pubkey: string, isActive: boolean): Promise<void> {
  if (isActive) await endSession();
  await removeAccount(pubkey);
  await deleteAccountName(pubkey);
  const perAccountKeys = [
    'mutes', 'blocks', 'bookmarks', 'pins', 'nwcUri', 'notif_last_seen', 'notif_unread', 'notif_known', 'notif_pages', 'notif_shown', 'composer_draft', 'wot', 'nip07Permissions', 'deletedNotes', 'dmRelays', 'dmSeen', 'relays', 'mediaServers', 'nostru:spscan', 'nostru:dmPeople', 'nostru:dmRooms', 'nostru:groupLinks', 'nostru:sharedMessages', 'nostru:messageMarks', 'nostru:notes', 'nostru:reminders', 'nostru:drafts', 'nostru:sharedDrafts', 'nostru:feedback', 'nostru:articles', 'nostru:lastFeed', 'nostru:scheduled', 'nostru:uploads', 'nostru:ownMutes', 'nostru:ownBookmarks', 'nostru:onAir', 'nostru:receiptKey', 'nostru:payPlaces', 'nostru:ownNewest', 'nostru:brought',
  ].map(k => `${k}:${pubkey}`);
  await chrome.storage.local.remove([...perAccountKeys, ...perAccountKeys.map(asideKey)]);
  await dropAllPictures(pubkey).catch(() => { /* nobody can open them without the drafts */ });
}

// The key that Nostru had for an account until now: the open one, or the saved one when the password opens it
async function keyBefore(pubkey: string, password?: string): Promise<string | null> {
  const open = await restoreSession();
  if (open?.pubkey === pubkey) return bytesToHex(open.key);
  if (!password || !await hasSealed(pubkey)) return null;
  const saved = (await loadAccounts()).accounts.find(a => a.pubkey === pubkey);
  try {
    return saved ? bytesToHex(decryptKey(saved.ncryptsec, password)) : null;
  } catch {
    return null; // another password
  }
}

// The account is with a signer app and not open, so only the password it has now opens what is saved with it
export async function needsOldPassword(pubkey: string): Promise<boolean> {
  const [open, store, sealed] = await Promise.all([restoreSession(), loadAccounts(), hasSealed(pubkey)]);
  return sealed && open?.pubkey !== pubkey && !!store.accounts.find(a => a.pubkey === pubkey)?.remote;
}

// The drafts and notes here open only with the key that this account has now, and the password does not open that key
export class OldPasswordError extends Error {}

async function restoreSession(): Promise<{ pubkey: string; key: Uint8Array; isRemote: boolean } | null> {
  const result = await chrome.storage.session.get(SESSION_KEY);
  const cached = result[SESSION_KEY] as { pubkey: string; hex?: string; clientHex?: string } | undefined;
  const hex = cached?.hex ?? cached?.clientHex;
  if (!cached || !hex) return null;
  return { pubkey: cached.pubkey, key: hexToBytes(hex), isRemote: !cached.hex };
}

// --- state ---

type Session =
  | { status: 'loading' }
  | { status: 'onboarding' }
  | { status: 'locked'; account: Account; allAccounts: Account[] }
  | { status: 'unlocked'; account: Account; allAccounts: Account[]; privkey: Uint8Array }
  // The account's key is in a signer app. Nostru has only its own key for talking to that app.
  | { status: 'unlocked'; account: Account; allAccounts: Account[]; privkey: null; clientKey: Uint8Array; remote: RemoteInfo };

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
      // An account that moved between Nostru and a signer app has to be opened again
      if (state.status === 'unlocked' && state.account.pubkey === account.pubkey && !state.account.remote === !account.remote) {
        return { ...state, account, allAccounts: action.store.accounts };
      }
      return { status: 'locked', account, allAccounts: action.store.accounts };
    }
    case 'UNLOCKED': {
      if (state.status !== 'locked') return state;
      const { account, allAccounts } = state;
      if (account.remote) return { status: 'unlocked', account, allAccounts, privkey: null, clientKey: action.privkey, remote: account.remote };
      return { status: 'unlocked', account, allAccounts, privkey: action.privkey };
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
  importKey: (input: string, password: string, withoutOld?: boolean) => Promise<void>;
  restoreAccount: (pubkey: string, ncryptsec: string, privkey: Uint8Array) => Promise<void>;
  addRemoteAccount: (found: RemoteSession, password: string) => Promise<void>;
  moveToPhone: (found: RemoteSession, password: string) => Promise<void>;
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
        if (account && account.pubkey === cached.pubkey && !!account.remote === cached.isRemote) {
          dispatch({ type: 'UNLOCKED', privkey: cached.key });
        }
      }
    })();
  }, []);

  const now = useRef(session);
  now.current = session;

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
      if (areaName === 'session' && changes[SESSION_KEY]) {
        if (!changes[SESSION_KEY].newValue) {
          dispatch({ type: 'LOCKED' });
        } else {
          void takeNewKey();
        }
      }
    };
    // Another window connected the signer app again, or moved the key: with the old key this one could not read what is
    // saved from now on
    async function takeNewKey() {
      const [store, cached] = await Promise.all([loadAccounts(), restoreSession()]);
      const { current } = now;
      if (!cached || current.status !== 'unlocked' || current.account.pubkey !== cached.pubkey) return;
      if (bytesToHex(current.privkey ?? current.clientKey) === bytesToHex(cached.key)) return;
      dispatch({ type: 'LOCKED' });
      dispatch({ type: 'STORE_UPDATED', store });
      const account = activeAccount(store);
      if (account?.pubkey === cached.pubkey && !!account.remote === cached.isRemote) dispatch({ type: 'UNLOCKED', privkey: cached.key });
    }
    chrome.storage.onChanged.addListener(listener);
    return () => chrome.storage.onChanged.removeListener(listener);
  }, []);

  const unlock = useCallback(async (password: string) => {
    if (session.status !== 'locked') return;
    const privkey = decryptKey(session.account.ncryptsec, password);
    if (!session.account.remote && derivePubkey(privkey) !== session.account.pubkey) throw new Error('The key that is saved here is not the one of this account. Import your nsec again.');
    await saveSession(session.account.pubkey, privkey, session.account.remote);
    dispatch({ type: 'UNLOCKED', privkey });
  }, [session]);

  // What was translated holds private messages too
  const openFor = session.status === 'unlocked' ? session.account.pubkey : null;
  useEffect(() => forgetTranslations, [openFor]);

  const lock = useCallback(() => {
    void endSession();
    dispatch({ type: 'LOCKED' });
  }, []);

  // Saves an account, in place of what was saved for it before, and opens it
  const enter = useCallback(async (account: Account, key: Uint8Array, password?: string) => {
    const { pubkey } = account;
    // Drafts, notes and the wallet link are encrypted with the key that Nostru holds, and that key may change here
    const old = await keyBefore(pubkey, password);
    if (old) {
      await getNwcUri(pubkey); // encrypts a link that a very old version saved as plain text
      await moveSealed(pubkey, old, bytesToHex(key));
    }
    const store = await upsertAccount(account, true);
    dispatch({ type: 'LOCKED' }); // or an open account would keep its old key
    dispatch({ type: 'STORE_UPDATED', store });
    await saveSession(pubkey, key, account.remote);
    await runMigrationIfNeeded(pubkey);
    dispatch({ type: 'UNLOCKED', privkey: key });
  }, []);

  // Accepts the pre-generated keypair so the saved key is always the displayed key.
  const createAccount = useCallback(async (privkey: Uint8Array, password: string) => {
    const account = buildEncryptedAccount(privkey, password);
    await markNewAccount(account.pubkey);
    await enter(account, privkey);
  }, [enter]);

  const importKey = useCallback(async (input: string, password: string, withoutOld = false) => {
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
      ncryptsec = encryptKey(privkey, password); // the one that came may be made to be opened quickly, by anyone who finds it
    } else {
      privkey = parsePrivkey(trimmed);
      const built = buildEncryptedAccount(privkey, password);
      pubkey = built.pubkey;
      ncryptsec = built.ncryptsec;
    }

    if (!withoutOld && await needsOldPassword(pubkey) && await keyBefore(pubkey, password) === null) throw new OldPasswordError();
    await enter({ pubkey, ncryptsec }, privkey, password);
  }, [enter]);

  // Saves a pre-computed {pubkey, ncryptsec} (produced by verifyAndReimport) and unlocks the session.
  const restoreAccount = useCallback(async (pubkey: string, ncryptsec: string, privkey: Uint8Array) => {
    await enter({ pubkey, ncryptsec }, privkey);
  }, [enter]);

  const addRemoteAccount = useCallback(async ({ pubkey, clientKey, info }: RemoteSession, password: string) => {
    const existing = (await loadAccounts()).accounts.find(a => a.pubkey === pubkey);
    // Nostru's copy of a key goes away only in Settings, where the user is told what that means
    if (existing && !existing.remote) {
      throw new Error('This account is already in Nostru, with its secret key. Open it and choose Settings, Account and keys, Move this key to your phone.');
    }
    await enter({ pubkey, ncryptsec: encryptKey(clientKey, password), remote: info }, clientKey, password);
  }, [enter]);

  const moveToPhone = useCallback(async ({ pubkey, clientKey, info }: RemoteSession, password: string) => {
    if (session.status !== 'unlocked' || !session.privkey || session.account.pubkey !== pubkey) throw new Error('Open the account first');
    decryptKey(session.account.ncryptsec, password); // the same password stays in use
    await enter({ pubkey, ncryptsec: encryptKey(clientKey, password), remote: info }, clientKey, password);
  }, [session, enter]);

  const switchAccount = useCallback(async (pubkey: string) => {
    if (session.status === 'unlocked' && session.account.pubkey === pubkey) return;
    await endSession();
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
    const expected = session.privkey ? session.account.pubkey : derivePubkey(session.clientKey);
    const newNcryptsec = reEncryptVerified(session.account.ncryptsec, oldPassword, newPassword, expected);
    const store = await upsertAccount({ ...session.account, ncryptsec: newNcryptsec }, false);
    dispatch({ type: 'STORE_UPDATED', store });
  }, [session]);

  const revealNsec = useCallback(async (password: string): Promise<string> => {
    if (session.status !== 'unlocked') throw new Error('Account not unlocked');
    if (!session.privkey) throw new Error('The key is in your signer app');
    decryptKey(session.account.ncryptsec, password); // verify password
    return encodePrivkey(session.privkey);
  }, [session]);

  const exportNcryptsec = useCallback(async (password: string): Promise<string> => {
    if (session.status !== 'unlocked') throw new Error('Account not unlocked');
    if (!session.privkey) throw new Error('The key is in your signer app');
    decryptKey(session.account.ncryptsec, password); // verify password
    return session.account.ncryptsec;
  }, [session]);

  return (
    <Ctx.Provider value={{ session, accountNames, unlock, lock, createAccount, importKey, restoreAccount, addRemoteAccount, moveToPhone, switchAccount, deleteAccount, changePassword, revealNsec, exportNcryptsec }}>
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

// The connection to the signer app, for an account whose key is there
export function useRemoteSession(): RemoteSession | null {
  const { session } = useAccount();
  const remote = session.status === 'unlocked' && !session.privkey ? session : null;
  const { clientKey, remote: info } = remote ?? {};
  const pubkey = remote?.account.pubkey;
  return useMemo(() => (pubkey && clientKey && info ? { pubkey, clientKey, info } : null), [pubkey, clientKey, info]);
}

export { bytesToHex };
