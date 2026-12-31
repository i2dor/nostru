import { describe, expect, it, vi } from 'vitest';
import { sha256 } from '@noble/hashes/sha2.js';
import { bytesToHex } from '@noble/hashes/utils.js';

const proof = '07'.repeat(32);
vi.mock('light-bolt11-decoder', () => ({
  decode: (code: string) => {
    if (code !== 'lnbc1') throw new Error('not an invoice');
    return { sections: [{ name: 'payment_hash', value: bytesToHex(sha256(new Uint8Array(32).fill(7))) }] };
  },
}));

import { isPaidBy } from './invoice';

describe('the proof of a payment', () => {
  it('is the number whose hash stands in the invoice', () => {
    expect(isPaidBy('lnbc1', proof)).toBe(true);
    for (const wrong of ['', '08'.repeat(32), 'zz', `${proof}00`]) expect(isPaidBy('lnbc1', wrong)).toBe(false);
    expect(isPaidBy('nonsense', proof)).toBe(false);
  });
});
