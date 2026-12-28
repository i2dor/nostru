import { secp256k1 } from '@noble/curves/secp256k1.js';
import { bytesToHex, hexToBytes } from '@noble/hashes/utils.js';
import { bech32 } from '@scure/base';
import { seal, unseal } from '../keys/seal';

// The key in use, and the ones used before it. Nothing here is ever deleted: money may still arrive on an old address.
const CURRENT = 'nostru:paykey:';
const OLD = 'nostru:paykeyOld:';
const HRP = 'nostrupay';
const LABEL = 'nostru:payment-key-v1';

export function generatePaymentPriv(): string {
  const n = secp256k1.Point.Fn.ORDER;
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  const d = BigInt('0x' + bytesToHex(bytes)) % (n - 1n) + 1n;
  return d.toString(16).padStart(64, '0');
}

// The form the user saves. Its own prefix, so that it cannot be taken for an nsec, and a checksum against typos.
export function encodePaymentKey(privHex: string): string {
  return bech32.encode(HRP, bech32.toWords(hexToBytes(privHex)));
}

export function parsePaymentKey(input: string, socialPrivHex: string): string {
  const text = input.trim().toLowerCase();
  if (text.startsWith('nsec1')) throw new Error('This is a Nostr key. The payment key must be a different one.');
  let hex = text;
  if (text.startsWith(HRP + '1')) {
    try {
      const { words } = bech32.decode(text as `${string}1${string}`);
      hex = bytesToHex(bech32.fromWords(words));
    } catch { throw new Error('This payment key has a typo.'); }
  }
  if (!/^[0-9a-f]{64}$/.test(hex)) throw new Error('Not a payment key. It starts with nostrupay1.');
  const d = BigInt('0x' + hex);
  if (d === 0n || d >= secp256k1.Point.Fn.ORDER) throw new Error('Not a valid payment key.');
  if (hex === socialPrivHex) throw new Error('This is your Nostr key. The payment key must be a different one.');
  return hex;
}

async function readStored(pubkey: string): Promise<{ current?: string; old: string[] }> {
  const data = await chrome.storage.local.get([CURRENT + pubkey, OLD + pubkey]);
  return { current: data[CURRENT + pubkey] as string | undefined, old: (data[OLD + pubkey] as string[] | undefined) ?? [] };
}

// The key in use first, then the old ones, newest first
export async function loadPaymentKeys(pubkey: string, socialPrivHex: string): Promise<string[]> {
  const { current, old } = await readStored(pubkey);
  const keys = await Promise.all((current ? [current, ...old] : old).map(e => unseal(e, socialPrivHex, LABEL)));
  return keys.filter((k): k is string => k !== null);
}

// The key it replaces is kept, even one that cannot be read
export async function setPaymentKey(pubkey: string, privHex: string, socialPrivHex: string): Promise<void> {
  const { current, old } = await readStored(pubkey);
  const all = current ? [current, ...old] : old;
  const plain = await Promise.all(all.map(e => unseal(e, socialPrivHex, LABEL)));
  if (current && plain[0] === privHex) return;
  await chrome.storage.local.set({
    [CURRENT + pubkey]: await seal(privHex, socialPrivHex, LABEL),
    [OLD + pubkey]: all.filter((_, i) => plain[i] !== privHex),
  });
}
