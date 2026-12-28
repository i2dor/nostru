import { sha256 } from '@noble/hashes/sha2.js';
import { bytesToHex, concatBytes, hexToBytes } from '@noble/hashes/utils.js';

// Encrypts text with a key made from the account's Nostr key, so it opens only while the account is unlocked.
// That key is already a strong 256-bit secret, so SHA-256 is enough to derive from it.
// Each use has its own label, and so its own encryption key.
async function keyFor(privHex: string, label: string): Promise<CryptoKey> {
  const bits = sha256(concatBytes(hexToBytes(privHex), new TextEncoder().encode(label)));
  return crypto.subtle.importKey('raw', bits as Uint8Array<ArrayBuffer>, 'AES-GCM', false, ['encrypt', 'decrypt']);
}

export async function seal(plain: string, privHex: string, label: string): Promise<string> {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await keyFor(privHex, label), new TextEncoder().encode(plain));
  return bytesToHex(iv) + bytesToHex(new Uint8Array(ct));
}

export async function unseal(sealed: string, privHex: string, label: string): Promise<string | null> {
  try {
    const bytes = hexToBytes(sealed) as Uint8Array<ArrayBuffer>;
    const pt = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: bytes.slice(0, 12) }, await keyFor(privHex, label), bytes.slice(12));
    return new TextDecoder().decode(pt);
  } catch { return null; }
}
