import { loadAccounts } from './accounts';

const NAMES_KEY = 'nostru:accountNames';

export function normalizeAccountName(displayName: unknown, name: unknown): string | null {
  const dn = typeof displayName === 'string' ? displayName.trim() : '';
  const n = typeof name === 'string' ? name.trim() : '';
  const result = dn || n;
  if (!result) return null;
  return result.slice(0, 40);
}

export type AccountNames = Record<string, string>;

export async function loadAccountNames(): Promise<AccountNames> {
  const result = await chrome.storage.local.get(NAMES_KEY);
  return (result[NAMES_KEY] as AccountNames | undefined) ?? {};
}

// Saves a name only when the account still exists and the name has changed.
// Callers must pass a trimmed string of at most 40 characters.
export async function saveAccountName(pubkey: string, name: string): Promise<void> {
  const { accounts } = await loadAccounts();
  if (!accounts.some(a => a.pubkey === pubkey)) return;
  const names = await loadAccountNames();
  if (names[pubkey] === name) return;
  names[pubkey] = name;
  await chrome.storage.local.set({ [NAMES_KEY]: names });
}

export async function deleteAccountName(pubkey: string): Promise<void> {
  const names = await loadAccountNames();
  if (!(pubkey in names)) return;
  delete names[pubkey];
  await chrome.storage.local.set({ [NAMES_KEY]: names });
}
