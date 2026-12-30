import { secp256k1 } from '@noble/curves/secp256k1.js';
import { bytesToHex, concatBytes, hexToBytes } from '@noble/hashes/utils.js';
import { bech32m } from '@scure/base';

// The part of another wallet that finds payments and cannot spend them
export interface ScanWallet {
  scanPriv: string;
  spendPub: string;
}

const HRP = 'spscan';

// BIP-392: spscan1..., alone or inside a descriptor such as sp([deadbeef/352h/0h/0h]spscan1...)#checksum
export function parseScanKey(input: string): ScanWallet {
  const text = input.trim().replace(/^sp\((.*)\)(#[a-z0-9]{8})?$/i, '$1').replace(/^\[[^\]]*\]/, '').toLowerCase();
  if (/^t?spspend1/.test(text) || /^(nsec|nostrupay)1/.test(text)) {
    throw new Error('This key can spend money, so it does not belong here. Paste the scan key, which starts with spscan1.');
  }
  if (text.startsWith('tspscan1')) throw new Error('This scan key is for a test network. Nostru looks for payments on the main one.');
  if (!text.startsWith(`${HRP}1`)) throw new Error('Not a scan key. It starts with spscan1.');
  try {
    const { prefix, words } = bech32m.decode(text as `${string}1${string}`, 1023);
    const bytes = bech32m.fromWords(words.slice(1));
    if (prefix !== HRP || words[0] !== 0 || bytes.length !== 65) throw new Error('length');
    const scanPriv = bytesToHex(bytes.slice(0, 32));
    const spendPub = bytesToHex(bytes.slice(32));
    const d = BigInt('0x' + scanPriv);
    if (d === 0n || d >= secp256k1.Point.Fn.ORDER) throw new Error('range');
    secp256k1.Point.fromHex(spendPub);
    return { scanPriv, spendPub };
  } catch {
    throw new Error('This scan key has a typo.');
  }
}

export function watchedAddress({ scanPriv, spendPub }: ScanWallet): string {
  const scanPub = secp256k1.Point.BASE.multiply(BigInt('0x' + scanPriv)).toBytes(true);
  return bech32m.encode('sp', [0, ...bech32m.toWords(concatBytes(scanPub, hexToBytes(spendPub)))], 1023);
}
