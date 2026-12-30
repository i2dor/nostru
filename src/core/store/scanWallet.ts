import { seal, unseal } from '../keys/seal';
import type { ScanWallet } from '../sp/watch';

// The scan key of another wallet. It cannot spend, but it shows every payment, so it is encrypted like the payment key.
// The secret is the account's key or, when that is in a signer app, Nostru's own key for talking to the app.
const keyFor = (pubkey: string) => `nostru:spscan:${pubkey}`;
const LABEL = 'nostru:scan-key-v1';

export async function loadScanWallet(pubkey: string, secretHex: string): Promise<ScanWallet | null> {
  const stored = (await chrome.storage.local.get(keyFor(pubkey)))[keyFor(pubkey)] as string | undefined;
  const plain = stored && await unseal(stored, secretHex, LABEL);
  return plain ? JSON.parse(plain) as ScanWallet : null;
}

export async function saveScanWallet(pubkey: string, wallet: ScanWallet | null, secretHex: string): Promise<void> {
  if (!wallet) { await chrome.storage.local.remove(keyFor(pubkey)); return; }
  await chrome.storage.local.set({ [keyFor(pubkey)]: await seal(JSON.stringify(wallet), secretHex, LABEL) });
}

// The account's key moves to a signer app, and with it what the scan key is encrypted with
export async function resealScanWallet(pubkey: string, oldSecretHex: string, newSecretHex: string): Promise<void> {
  const wallet = await loadScanWallet(pubkey, oldSecretHex);
  if (wallet) await saveScanWallet(pubkey, wallet, newSecretHex);
}
