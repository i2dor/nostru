import { describe, it, expect } from 'vitest';
import { generateKeypair, derivePubkey } from './crypto';
import { encryptKey, decryptKey } from './nip49';
import { encodePrivkey } from './bech32';
import { buildEncryptedAccount, keyForPhone, reEncryptVerified, verifyAndReimport } from './account';

const FAST = 1; // logn=1 for fast argon2 in tests

describe('buildEncryptedAccount', () => {
  it('stored key equals provided key', () => {
    // Old bug: createAccount() called generateKeypair() internally, so the saved
    // key was different from the one displayed. This test verifies the invariant.
    const { privkey, pubkey } = generateKeypair();
    const account = buildEncryptedAccount(privkey, 'password123', FAST);

    expect(account.pubkey).toBe(pubkey);

    const decrypted = decryptKey(account.ncryptsec, 'password123');
    expect(Array.from(decrypted)).toEqual(Array.from(privkey));
  });

  it('wrong password cannot decrypt', () => {
    const { privkey } = generateKeypair();
    const account = buildEncryptedAccount(privkey, 'correct-pass', FAST);
    expect(() => decryptKey(account.ncryptsec, 'wrong-pass')).toThrow();
  });
});

describe('keyForPhone', () => {
  it('holds the same key under the same password, and needs that password', () => {
    const { privkey } = generateKeypair();
    const { ncryptsec } = buildEncryptedAccount(privkey, 'password123', FAST);
    const text = keyForPhone(ncryptsec, 'password123', FAST);
    expect(Array.from(decryptKey(text, 'password123'))).toEqual(Array.from(privkey));
    expect(() => keyForPhone(ncryptsec, 'wrong-pass', FAST)).toThrow('invalid tag');
  });
});

describe('verifyAndReimport', () => {
  it('throws when nsec belongs to a different pubkey than expected', () => {
    const { privkey: wrongPrivkey } = generateKeypair();
    const { pubkey: expectedPubkey } = generateKeypair(); // different account
    const wrongNsec = encodePrivkey(wrongPrivkey);
    // The function must throw before writing anything - it is pure (no storage calls)
    expect(() => verifyAndReimport(wrongNsec, expectedPubkey, 'new-pass', FAST))
      .toThrow('Key does not match account');
  });

  it('succeeds with matching nsec and returns consistent pubkey, ncryptsec, privkey', () => {
    const { privkey } = generateKeypair();
    const nsec = encodePrivkey(privkey);
    const expectedPubkey = derivePubkey(privkey);
    const result = verifyAndReimport(nsec, expectedPubkey, 'new-password', FAST);
    expect(result.pubkey).toBe(expectedPubkey);
    const decrypted = decryptKey(result.ncryptsec, 'new-password');
    expect(Array.from(decrypted)).toEqual(Array.from(result.privkey));
    expect(Array.from(decrypted)).toEqual(Array.from(privkey));
  });
});

describe('reEncryptVerified', () => {
  it('new password decrypts to the same pubkey', () => {
    const { privkey, pubkey } = generateKeypair();
    const ncryptsec = encryptKey(privkey, 'old-pass', FAST);
    const newNcryptsec = reEncryptVerified(ncryptsec, 'old-pass', 'new-pass', pubkey, FAST);
    const restored = decryptKey(newNcryptsec, 'new-pass');
    expect(derivePubkey(restored)).toBe(pubkey);
  });

  it('wrong old password throws before producing any output', () => {
    const { privkey, pubkey } = generateKeypair();
    const ncryptsec = encryptKey(privkey, 'correct', FAST);
    expect(() => reEncryptVerified(ncryptsec, 'wrong', 'new-pass', pubkey, FAST)).toThrow();
  });

  it('wrong expectedPubkey throws', () => {
    const { privkey } = generateKeypair();
    const { pubkey: otherPubkey } = generateKeypair();
    const ncryptsec = encryptKey(privkey, 'pass', FAST);
    expect(() => reEncryptVerified(ncryptsec, 'pass', 'new-pass', otherPubkey, FAST)).toThrow('Account mismatch');
  });
});
