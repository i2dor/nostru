import { bytesToHex, hexToBytes } from '@noble/hashes/utils.js';
import { sha256 } from '@noble/hashes/sha2.js';
import { privToXonlyPubHex } from '../nsp';
import { generatePaymentPriv, loadPaymentKeys, setPaymentKey } from './paymentKey';
import { setSpSettings, type SpSettings } from './spSettings';

// A short hash, so that the settings do not show which addresses belong to the account
const idOf = (paymentPrivHex: string) => bytesToHex(sha256(hexToBytes(privToXonlyPubHex(paymentPrivHex)))).slice(0, 16);

// When Nostru made this key here, in seconds. Unknown for a key that was pasted: it can be older than that.
export function madeAt(settings: SpSettings, paymentPrivHex: string, inUse: boolean): number | undefined {
  return settings.made?.[idOf(paymentPrivHex)] ?? (inUse ? settings.since : undefined);
}

// "since" is about the key in use, so its date moves to the list before another key takes its place
async function withDateKept(pubkey: string, socialPrivHex: string, { since, ...settings }: SpSettings): Promise<SpSettings> {
  const [current] = await loadPaymentKeys(pubkey, socialPrivHex);
  if (!current || since === undefined) return settings;
  return { ...settings, made: { [idOf(current)]: since, ...settings.made } };
}

// Puts a new random key in place of the one in use, which is kept with the older ones.
// "Not saved yet" is written first, so that the new address never shows before its key is saved.
export async function makeNewPaymentKey(pubkey: string, socialPrivHex: string, settings: SpSettings): Promise<void> {
  const kept = { ...await withDateKept(pubkey, socialPrivHex, settings), saved: false };
  const key = generatePaymentPriv();
  await setSpSettings(pubkey, kept);
  await setPaymentKey(pubkey, key, socialPrivHex);
  await setSpSettings(pubkey, { ...kept, on: true, made: { ...kept.made, [idOf(key)]: Math.floor(Date.now() / 1000) } });
}

// The dates are written first, so that a pasted key never gets the date of the key before it
export async function switchToPastedKey(pubkey: string, key: string, socialPrivHex: string, settings: SpSettings): Promise<void> {
  const kept = await withDateKept(pubkey, socialPrivHex, settings);
  await setSpSettings(pubkey, kept);
  await setPaymentKey(pubkey, key, socialPrivHex);
  await setSpSettings(pubkey, { ...kept, on: true, saved: true });
}
