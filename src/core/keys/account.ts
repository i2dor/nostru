import { derivePubkey } from './crypto';
import { encryptKey, decryptKey } from './nip49';
import { parsePrivkey } from './bech32';

// Creates an encrypted account from an existing private key.
// The returned pubkey and ncryptsec are both derived from the same privkey,
// so the displayed key always equals the saved key.
export function buildEncryptedAccount(
  privkey: Uint8Array,
  password: string,
  logn = 18,
): { pubkey: string; ncryptsec: string } {
  const pubkey = derivePubkey(privkey);
  const ncryptsec = encryptKey(privkey, password, logn);
  return { pubkey, ncryptsec };
}

// The key, encrypted with the same password, for a signer app to scan.
// The saved form needs 256 MB of memory to open, too much for an older phone. This one needs 64 MB.
export function keyForPhone(ncryptsec: string, password: string, logn = 16): string {
  return encryptKey(decryptKey(ncryptsec, password), password, logn);
}

// Re-encrypts with newPassword and verifies the result decrypts to expectedPubkey before returning.
// Throws before writing anything if the pubkey check fails.
export function reEncryptVerified(
  ncryptsec: string,
  oldPassword: string,
  newPassword: string,
  expectedPubkey: string,
  logn = 18,
): string {
  const privkey = decryptKey(ncryptsec, oldPassword);
  const derived = derivePubkey(privkey);
  if (derived !== expectedPubkey) throw new Error('Account mismatch');
  const newNcryptsec = encryptKey(privkey, newPassword, logn);
  const check = decryptKey(newNcryptsec, newPassword);
  if (derivePubkey(check) !== expectedPubkey) throw new Error('Re-encryption verification failed');
  return newNcryptsec;
}

// Verifies that nsec belongs to expectedPubkey, then re-encrypts with newPassword.
// Throws before computing anything if the pubkey does not match.
export function verifyAndReimport(
  nsec: string,
  expectedPubkey: string,
  newPassword: string,
  logn = 18,
): { pubkey: string; ncryptsec: string; privkey: Uint8Array } {
  const privkey = parsePrivkey(nsec.trim());
  const pubkey = derivePubkey(privkey);
  if (pubkey !== expectedPubkey) {
    throw new Error('Key does not match account');
  }
  const ncryptsec = encryptKey(privkey, newPassword, logn);
  return { pubkey, ncryptsec, privkey };
}
