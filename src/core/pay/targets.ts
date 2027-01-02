import { sha256 } from '@noble/hashes/sha2.js';
import { createBase58check } from '@scure/base';
import { isSpAddress } from '../nsp';
import { isSegwitAddress } from '../sp/address';
import { lightningCode } from '../wallet/lnurl';

// Where people can be paid, as they say it on their profile for every Nostr app (NIP-A3)
export const PAY_KIND = 10133;
export interface PayTarget { type: string; address: string }

const base58check = createBase58check(sha256);
function startsWithVersion(address: string, versions: number[]): boolean {
  try {
    const bytes = base58check.decode(address);
    return bytes.length === 21 && versions.includes(bytes[0]);
  } catch { return false; }
}

const isName = (address: string) => lightningCode(address) !== null; // name@domain

export interface PayType {
  name: string;
  like: string;                       // what one looks like, in the empty field
  fits: (address: string) => boolean;
  code: (address: string) => string;  // what a wallet scans
  page?: true;                        // the code is a web page, which can be opened
}

const plain = (address: string) => address;
const shape = (pattern: RegExp) => (address: string) => pattern.test(address);

export const PAY_TYPES: Record<string, PayType> = {
  lightning: { name: 'Lightning', like: 'you@wallet.com', fits: isName, code: address => lightningCode(address)! },
  bip352: { name: 'Silent Payments', like: 'sp1...', fits: isSpAddress, code: plain },
  bitcoin: { name: 'Bitcoin', like: 'bc1...', fits: address => isSegwitAddress(address) || startsWithVersion(address, [0, 5]), code: address => `bitcoin:${address}` },
  bip353: { name: 'Bitcoin name', like: 'you@domain.com', fits: isName, code: plain },
  monero: { name: 'Monero', like: '4... or 8...', fits: shape(/^[48](?:[1-9A-HJ-NP-Za-km-z]{94}|[1-9A-HJ-NP-Za-km-z]{105})$/), code: address => `monero:${address}` },
  paypal: { name: 'PayPal', like: 'the name in your paypal.me link', fits: shape(/^[A-Za-z0-9]{1,40}$/), code: name => `https://paypal.me/${name}`, page: true },
  revolut: { name: 'Revolut', like: 'the name in your revolut.me link', fits: shape(/^[A-Za-z0-9]{2,40}$/), code: name => `https://revolut.me/${name}`, page: true },
  cashme: { name: 'Cash App', like: '$name', fits: shape(/^\$[A-Za-z0-9_-]{1,30}$/), code: name => `https://cash.app/${name}`, page: true },
  venmo: { name: 'Venmo', like: 'your username', fits: shape(/^[A-Za-z0-9_-]{2,40}$/), code: name => `https://venmo.com/u/${name}`, page: true },
};

export const payName = (type: string): string => PAY_TYPES[type].name;
export const payCode = ({ type, address }: PayTarget): string => PAY_TYPES[type].code(address);

const MAX = 12;

// Only the kinds above, and only what fits their rules. Other coins are left out on purpose, also those that another app put there.
export function payTargets(tags: string[][]): PayTarget[] {
  const found = new Map<string, PayTarget>();
  for (const [name, type, address] of tags) {
    if (name !== 'payto' || typeof type !== 'string' || typeof address !== 'string') continue;
    if (Object.hasOwn(PAY_TYPES, type) && PAY_TYPES[type].fits(address)) found.set(`${type} ${address}`, { type, address });
  }
  return [...found.values()].slice(0, MAX);
}

// People paste links and codes too. What is left of them is the address alone.
export function cleanAddress(type: string, written: string): string {
  let text = written.trim();
  if (PAY_TYPES[type]?.page) {
    text = text.replace(/^https?:\/\//i, '').replace(/^(?:www\.)?(?:paypal\.me|paypal\.com\/paypalme|revolut\.me|cash\.app|venmo\.com\/u|venmo\.com)\//i, '').replace(/[/?].*$/, '');
    text = text.replace(/^@/, '');
    if (type === 'cashme' && text && !text.startsWith('$')) text = `$${text}`;
    return text;
  }
  text = text.replace(/^[a-z]+:(?:\/\/)?/i, '').replace(/^₿/, '').replace(/\?.*$/, '');
  if (type === 'bitcoin' && /^BC1/.test(text)) return text.toLowerCase();
  return type === 'lightning' || type === 'bip353' ? text.toLowerCase() : text;
}

// Why it cannot be added, or ''
export function payProblem(type: string, address: string, have: PayTarget[]): string {
  const kind = PAY_TYPES[type];
  if (!kind || !address) return 'Write the address first.';
  if (/^nsec1|^nostrupay1|^spspend1|^spscan1|^[5KL][1-9A-HJ-NP-Za-km-z]{50,51}$|^xprv/i.test(address)) return 'This is a secret key, not an address. Never give it to anyone.';
  if (!kind.fits(address)) return `This is not a ${kind.name} address, or a letter of it is wrong. Copy it again from your wallet.`;
  if (have.some(t => t.type === type && t.address === address)) return 'It is on your profile already.';
  if (have.length >= MAX) return `No more than ${MAX}. Take one off first.`;
  return '';
}
