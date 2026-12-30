import { describe, expect, it } from 'vitest';
import { secp256k1 } from '@noble/curves/secp256k1.js';
import { bytesToHex, concatBytes, hexToBytes } from '@noble/hashes/utils.js';
import { bech32m } from '@scure/base';
import { isSpAddress } from '../nsp';
import { parseScanKey, watchedAddress } from './watch';

// The receiver of the first BIP-352 test vector, with its address
const SCAN = '0f694e068028a717f8af6b9411f9a133dd3565258714cc226594b34db90c1f2c';
const SPEND_PRIV = '9d6ad855ce3417ef84e836892e5a56392bfba05fa5d97ccea30e266f540e08b3';
const ADDRESS = 'sp1qqgste7k9hx0qftg6qmwlkqtwuy6cycyavzmzj85c6qdfhjdpdjtdgqjuexzk6murw56suy3e0rd2cgqvycxttddwsvgxe2usfpxumr70xc9pkqwv';

const pub = (priv: string) => bytesToHex(secp256k1.Point.BASE.multiply(BigInt('0x' + priv)).toBytes(true));
const encode = (hrp: string, payload: Uint8Array, version = 0) => bech32m.encode(hrp, [version, ...bech32m.toWords(payload)], 1023);
const spscan = (scan: string, spend: string, hrp = 'spscan') => encode(hrp, concatBytes(hexToBytes(scan), hexToBytes(spend)));

describe('parseScanKey', () => {
  const key = spscan(SCAN, pub(SPEND_PRIV));
  const wallet = { scanPriv: SCAN, spendPub: pub(SPEND_PRIV) };

  it('reads the two halves, and gives the address that the wallet shows', () => {
    expect(key.startsWith('spscan1q')).toBe(true);
    expect(parseScanKey(key)).toEqual(wallet);
    expect(watchedAddress(parseScanKey(key))).toBe(ADDRESS);
    expect(isSpAddress(ADDRESS)).toBe(true);
  });

  it('reads it from a descriptor too', () => {
    for (const text of [` ${key}\n`, key.toUpperCase(), `sp(${key})`, `sp([deadbeef/352h/0h/0h]${key})`, `sp(${key})#abcd1234`]) {
      expect(parseScanKey(text)).toEqual(wallet);
    }
  });

  it('refuses every key that can spend', () => {
    const spspend = encode('spspend', concatBytes(hexToBytes(SCAN), hexToBytes(SPEND_PRIV)));
    for (const text of [spspend, `sp(${spspend})`, `sp([deadbeef/352h/0h/0h]${spspend})#abcd1234`, 'nsec1abc', 'nostrupay1abc']) {
      expect(() => parseScanKey(text)).toThrow('can spend money');
    }
  });

  it('refuses test networks, typos and other texts', () => {
    expect(() => parseScanKey(spscan(SCAN, pub(SPEND_PRIV), 'tspscan'))).toThrow('test network');
    expect(() => parseScanKey(key.slice(0, -1) + (key.endsWith('q') ? 'p' : 'q'))).toThrow('typo');
    expect(() => parseScanKey(spscan('00'.repeat(32), pub(SPEND_PRIV)))).toThrow('typo');
    expect(() => parseScanKey(spscan(SCAN, '05' + 'ab'.repeat(32)))).toThrow('typo');
    expect(() => parseScanKey('')).toThrow('Not a scan key');
    expect(() => parseScanKey('bc1qxyz')).toThrow('Not a scan key');
  });
});
