import { describe, expect, it } from 'vitest';
import { bech32, bech32m } from '@scure/base';
import { isSegwitAddress } from './address';

describe('an address for the money', () => {
  it('is one of those in the rules', () => {
    for (const good of [
      'BC1QW508D6QEJXTDG4Y5R3ZARVARY0C5XW7KV8F3T4', 'bc1qw508d6qejxtdg4y5r3zarvary0c5xw7kv8f3t4',
      'bc1p0xlxvlhemja6c4dqv22uapctqupfhlxm9h8z3k2e72q4k9hcz7vqzk5jj0', ' bc1qrp33g0q5c5txsp9arysrx4k6zdkfs4nce4xj0gdcccefvpysxf3qccfmv3\n',
    ]) expect(isSegwitAddress(good), good).toBe(true);
  });

  it('is nothing else', () => {
    const made = (kind: typeof bech32 | typeof bech32m, prefix: string, version: number, length: number) => kind.encode(prefix, [version, ...kind.toWords(new Uint8Array(length).fill(7))], 200);
    for (const bad of [
      '', 'bc1', '1BoatSLRHtKNngkdXEeobR76b53LETtpyT', 'tb1qw508d6qejxtdg4y5r3zarvary0c5xw7kxpjzsx',
      'bc1qw508d6qejxtdg4y5r3zarvary0c5xw7kv8f3t5',                       // one letter off
      'bc1qW508d6qejxtdg4y5r3zarvary0c5xw7kv8f3t4',                       // mixed letters
      'bc1p38j9r5y49hruaue7wxjce0updqjuyyx0kh56v8s25huc6995vvpql3jow4',   // from BIP-350, not valid
      made(bech32m, 'bc', 0, 20), made(bech32, 'bc', 1, 32),              // the other checksum
      made(bech32, 'bc', 0, 25), made(bech32m, 'bc', 1, 20), made(bech32m, 'bc', 2, 32), made(bech32, 'bc1x', 0, 20),
    ]) expect(isSegwitAddress(bad), bad).toBe(false);
  });
});
