import { secp256k1 } from '@noble/curves/secp256k1.js';
import { sha256 } from '@noble/hashes/sha2.js';
import { bytesToHex, concatBytes, hexToBytes } from '@noble/hashes/utils.js';
import { bech32 } from '@scure/base';

// The key in use, and the ones used before it. Nothing here is ever deleted: money may still arrive on an old address.
const CURRENT = 'nostru:paykey:';
const OLD = 'nostru:paykeyOld:';
const HRP = 'nostrupay';

// AES-GCM key derived deterministically from social privkey - no extra password needed.
// The social privkey is already a strong 256-bit secret, so SHA-256 is sufficient as KDF.
function deriveAesBits(socialPrivHex: string): Uint8Array {
  const label = new TextEncoder().encode('nostru:payment-key-v1');
  return sha256(concatBytes(hexToBytes(socialPrivHex), label));
}

async function importAesKey(bits: Uint8Array): Promise<CryptoKey> {
  return crypto.subtle.importKey('raw', bits as Uint8Array<ArrayBuffer>, 'AES-GCM', false, ['encrypt', 'decrypt']);
}

async function aesEncrypt(plain: string, socialPrivHex: string): Promise<string> {
  const key = await importAesKey(deriveAesBits(socialPrivHex));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, new TextEncoder().encode(plain));
  return bytesToHex(iv) + bytesToHex(new Uint8Array(ct));
}

async function aesDecrypt(encHex: string, socialPrivHex: string): Promise<string | null> {
  try {
    const key = await importAesKey(deriveAesBits(socialPrivHex));
    const bytes = hexToBytes(encHex) as Uint8Array<ArrayBuffer>;
    const pt = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: bytes.slice(0, 12) }, key, bytes.slice(12));
    return new TextDecoder().decode(pt);
  } catch { return null; }
}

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
  const keys = await Promise.all((current ? [current, ...old] : old).map(e => aesDecrypt(e, socialPrivHex)));
  return keys.filter((k): k is string => k !== null);
}

// The key it replaces is kept, even one that cannot be read
export async function setPaymentKey(pubkey: string, privHex: string, socialPrivHex: string): Promise<void> {
  const { current, old } = await readStored(pubkey);
  const all = current ? [current, ...old] : old;
  const plain = await Promise.all(all.map(e => aesDecrypt(e, socialPrivHex)));
  if (current && plain[0] === privHex) return;
  await chrome.storage.local.set({
    [CURRENT + pubkey]: await aesEncrypt(privHex, socialPrivHex),
    [OLD + pubkey]: all.filter((_, i) => plain[i] !== privHex),
  });
}
