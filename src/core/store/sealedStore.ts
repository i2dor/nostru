import { seal, unseal } from '../keys/seal';
import { SESSION_KEY } from '../keys/session';

export const asideKey = (name: string) => `nostru:aside:${name}`;

export async function readSealed(name: string, secretHex: string, label: string): Promise<string | null> {
  const stored = (await chrome.storage.local.get(name))[name] as string | undefined;
  return stored ? unseal(stored, secretHex, label) : null;
}

// What this key does not open is never written over. Either another window holds the newer key, and then this one is
// out of date; or the key that opened it is gone, and then the old text is kept under another name.
async function saveOld(pubkey: string, name: string, secretHex: string, label: string): Promise<void> {
  const stored = (await chrome.storage.local.get(name))[name] as string | undefined;
  if (!stored || await unseal(stored, secretHex, label) !== null) return;
  const session = (await chrome.storage.session.get(SESSION_KEY))[SESSION_KEY] as { pubkey: string; hex?: string; clientHex?: string } | undefined;
  if (session?.pubkey !== pubkey || (session.hex ?? session.clientHex) !== secretHex) {
    throw new Error('This account was opened again in another window. Load Nostru again here.');
  }
  await chrome.storage.local.set({ [asideKey(name)]: stored });
}

// plain: null takes it away
export async function writeSealed(pubkey: string, name: string, secretHex: string, label: string, plain: string | null): Promise<void> {
  await saveOld(pubkey, name, secretHex, label);
  if (plain === null) await chrome.storage.local.remove(name);
  else await chrome.storage.local.set({ [name]: await seal(plain, secretHex, label) });
}
