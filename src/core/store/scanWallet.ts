import { seal, unseal } from '../keys/seal';
import type { ScanWallet } from '../sp/watch';

// The scan key of another wallet. It cannot spend, but it shows every payment, so it is encrypted like the payment key.
// The secret is the account's key or, when that is in a signer app, Nostru's own key for talking to the app.
export const scanWalletKey = (pubkey: string) => `nostru:spscan:${pubkey}`;
export const SCAN_KEY_LABEL = 'nostru:scan-key-v1';

export async function loadScanWallet(pubkey: string, secretHex: string): Promise<ScanWallet | null> {
  const stored = (await chrome.storage.local.get(scanWalletKey(pubkey)))[scanWalletKey(pubkey)] as string | undefined;
  const plain = stored && await unseal(stored, secretHex, SCAN_KEY_LABEL);
  return plain ? JSON.parse(plain) as ScanWallet : null;
}

export async function saveScanWallet(pubkey: string, wallet: ScanWallet | null, secretHex: string): Promise<void> {
  if (!wallet) { await chrome.storage.local.remove(scanWalletKey(pubkey)); return; }
  await chrome.storage.local.set({ [scanWalletKey(pubkey)]: await seal(JSON.stringify(wallet), secretHex, SCAN_KEY_LABEL) });
}
