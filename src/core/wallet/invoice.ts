import { decode } from 'light-bolt11-decoder';
import { sha256 } from '@noble/hashes/sha2.js';
import { bytesToHex, hexToBytes } from '@noble/hashes/utils.js';

// A Lightning invoice (BOLT11) that somebody wrote in a post or a message
export interface Invoice {
  code: string;
  msats: number | null; // null: whoever pays chooses the amount
  about: string;
  expiresAt: number;
}

const DEFAULT_EXPIRY = 3600;
const MAX_ABOUT = 300;

// null for a code with a mistake, or one that is not for real bitcoin
export function readInvoice(written: string): Invoice | null {
  const code = written.trim().replace(/^lightning:/i, '');
  if (!/^lnbc[0-9]*[munp]?1/i.test(code)) return null;
  try {
    const { sections } = decode(code);
    const made = sections.find(s => s.name === 'timestamp');
    const lasts = sections.find(s => s.name === 'expiry');
    const amount = sections.find(s => s.name === 'amount');
    const about = sections.find(s => s.name === 'description');
    if (made?.name !== 'timestamp') return null;
    const msats = amount?.name === 'amount' && amount.value ? Number(amount.value) : null;
    if (msats !== null && !Number.isSafeInteger(msats)) return null;
    return {
      code: code.toLowerCase(),
      msats,
      about: about?.name === 'description' ? about.value.trim().slice(0, MAX_ABOUT) : '',
      expiresAt: made.value + (lasts?.name === 'expiry' ? lasts.value : DEFAULT_EXPIRY),
    };
  } catch {
    return null;
  }
}

// Whether the invoice was made for this payment (LUD-06, NIP-57): it can hold the hash of what the payer sent, or of what
// the service says about the payment. One without a hash says nothing, and many services make those.
export function isMadeFor(code: string, said: (string | undefined)[]): boolean {
  try {
    const hash = decode(code).sections.find(s => (s.name as string) === 'description_hash') as { value?: unknown } | undefined;
    return typeof hash?.value !== 'string' || said.some(text => text !== undefined && bytesToHex(sha256(new TextEncoder().encode(text))) === hash.value);
  } catch {
    return false;
  }
}

// Whoever got the money gives out the number behind the hash that stands in the invoice
export function isPaidBy(code: string, preimage: string): boolean {
  try {
    const hash = decode(code).sections.find(s => s.name === 'payment_hash');
    return hash?.name === 'payment_hash' && bytesToHex(sha256(hexToBytes(preimage))) === hash.value;
  } catch {
    return false;
  }
}

export const satsText = (msats: number) => `${(msats / 1000).toLocaleString(undefined, { maximumFractionDigits: 3 })} ${msats === 1000 ? 'sat' : 'sats'}`;
