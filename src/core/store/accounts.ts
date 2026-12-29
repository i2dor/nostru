const STORAGE_KEY = 'nostru:accounts';

export interface RemoteInfo {
  signer: string; // the key that the signer app talks with
  relays: string[];
}

export interface Account {
  pubkey: string;
  ncryptsec: string; // the account's key, or with a signer app only Nostru's key for talking to it
  remote?: RemoteInfo; // set when the account's key is in a signer app
}

export interface AccountsStore {
  accounts: Account[];
  activeId: string | null;
}

export async function loadAccounts(): Promise<AccountsStore> {
  const result = await chrome.storage.local.get(STORAGE_KEY);
  return (result[STORAGE_KEY] as AccountsStore | undefined) ?? { accounts: [], activeId: null };
}

export async function saveAccounts(store: AccountsStore): Promise<void> {
  await chrome.storage.local.set({ [STORAGE_KEY]: store });
}

export async function upsertAccount(account: Account, makeActive: boolean): Promise<AccountsStore> {
  const store = await loadAccounts();
  const idx = store.accounts.findIndex(a => a.pubkey === account.pubkey);
  if (idx >= 0) {
    store.accounts[idx] = account; // whole, so that nothing is left over from a signer app
  } else {
    store.accounts.push(account);
  }
  if (makeActive) store.activeId = account.pubkey;
  await saveAccounts(store);
  return store;
}

export async function removeAccount(pubkey: string): Promise<AccountsStore> {
  const store = await loadAccounts();
  store.accounts = store.accounts.filter(a => a.pubkey !== pubkey);
  if (store.activeId === pubkey) {
    store.activeId = store.accounts[0]?.pubkey ?? null;
  }
  await saveAccounts(store);
  return store;
}

export async function setActiveAccount(pubkey: string): Promise<AccountsStore> {
  const store = await loadAccounts();
  store.activeId = pubkey;
  await saveAccounts(store);
  return store;
}
