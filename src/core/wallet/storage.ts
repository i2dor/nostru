import { seal, unseal } from '../keys/seal';

// The wallet link can spend money, so it is saved encrypted and opens only while its account is unlocked
export const LABEL = 'nostru:wallet-link-v1';
export const SEALED = 'sealed:';

export const walletLinkKey = (pubkey: string) => `nwcUri:${pubkey}`;

export async function unlockedKey(pubkey: string): Promise<string | null> {
  const data = await chrome.storage.session.get('nostru:session');
  const session = data['nostru:session'] as { pubkey: string; hex?: string; clientHex?: string } | undefined;
  return session?.pubkey === pubkey ? session.hex ?? session.clientHex ?? null : null;
}

export async function getNwcUri(pubkey: string): Promise<string | null> {
  const k = walletLinkKey(pubkey);
  const saved = (await chrome.storage.local.get(k))[k] as string | undefined;
  if (!saved) return null;
  if (saved.startsWith(SEALED)) {
    const privHex = await unlockedKey(pubkey);
    return privHex && unseal(saved.slice(SEALED.length), privHex, LABEL);
  }
  // Older versions saved it as plain text
  await setNwcUri(pubkey, saved).catch(() => { /* locked: encrypted at the next unlock */ });
  return saved;
}

export async function setNwcUri(pubkey: string, uri: string): Promise<void> {
  const privHex = await unlockedKey(pubkey);
  if (!privHex) throw new Error('Unlock Nostru first');
  await chrome.storage.local.set({ [walletLinkKey(pubkey)]: SEALED + await seal(uri, privHex, LABEL) });
}

export async function clearNwcUri(pubkey: string): Promise<void> {
  await chrome.storage.local.remove(walletLinkKey(pubkey));
}
