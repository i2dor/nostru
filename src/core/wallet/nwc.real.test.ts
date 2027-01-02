import { expect, it } from 'vitest';
import { getPublicKey } from 'nostr-tools';
import { hexToBytes } from '@noble/hashes/utils.js';
import { parseNwcUri } from './nwc';

// With the real keys, without vi.mock
const SECRET = '1'.repeat(64);
const WALLET = getPublicKey(hexToBytes('2'.repeat(64)));
const uri = (wallet: string, secret: string) => `nostr+walletconnect://${wallet}?relay=wss://a.test&secret=${secret}`;

it('takes a connection with real keys, and refuses letters that are none', () => {
  expect(parseNwcUri(uri(WALLET, SECRET)).walletPubkey).toBe(WALLET);
  for (const [wallet, secret] of [[WALLET, '0'.repeat(64)], [WALLET, 'f'.repeat(64)], ['f'.repeat(64), SECRET]]) {
    expect(() => parseNwcUri(uri(wallet, secret))).toThrow('Copy it again');
  }
});
