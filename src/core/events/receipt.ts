import type { NostrEvent } from 'nostr-tools';
import { readInvoice } from '../wallet/invoice';
import { bech32 } from '@scure/base';
import { lud16ToUrl } from '../wallet/lnurl';
import { isHidden, isOwnHidden } from '../wallet/privateZap';

export interface Receipt {
  by: string | null; // null: they hide it
  msats: number;
  words: string;
  sure: boolean; // the wallet service of whoever got it signed it; otherwise anyone may have written it
  request?: NostrEvent; // of a hidden zap. Whoever got it may find the sender inside.
}

const HEX = /^[0-9a-f]{64}$/;
const tagOf = (event: { tags: string[][] }, name: string) => event.tags.find(t => t[0] === name)?.[1];

// What their wallet service signs with, and the address there
export interface ReceiptKey { key: string; address: string }

// Many people share one service, and it signs for all of them. A request that names the address of another one was paid to
// that one, whoever stands in it.
function isPaidTo(request: { tags: string[][] }, { address }: ReceiptKey): boolean {
  const named = tagOf(request, 'lnurl');
  if (!named || !address) return true;
  try {
    const url = new TextDecoder().decode(bech32.fromWords(bech32.decode(named.toLowerCase() as `lnurl1${string}`, 2000).words));
    return url.toLowerCase() === lud16ToUrl(address).toLowerCase();
  } catch {
    return named.includes('@') ? named.toLowerCase() === address.toLowerCase() : true; // some apps write it in a way of their own
  }
}

// A receipt of a zap to this person (NIP-57), or null for what cannot be one.
export function readReceipt(receipt: { pubkey: string; tags: string[][] }, to: string, service: ReceiptKey | null, isSigned: (event: NostrEvent) => boolean): Receipt | null {
  try {
    const request = JSON.parse(tagOf(receipt, 'description') ?? '') as NostrEvent;
    if (request.kind !== 9734 || !Array.isArray(request.tags) || tagOf(request, 'p') !== to || tagOf(receipt, 'p') !== to || !isSigned(request)) return null;
    const msats = readInvoice(tagOf(receipt, 'bolt11') ?? '')?.msats;
    const asked = tagOf(request, 'amount');
    if (!msats || (asked !== undefined && Number(asked) !== msats)) return null;
    const hidden = isHidden(request);
    return { by: hidden ? null : request.pubkey, msats, words: String(request.content).trim(), sure: service !== null && receipt.pubkey === service.key && isPaidTo(request, service), ...(hidden ? { request } : {}) };
  } catch {
    return null;
  }
}

// Whether this person, who uses Nostru here, sent the zap to this post. Only a request that they signed says so. An article
// keeps its address when it is changed, so a zap to an older version counts too.
export function zappedBy(receipt: { kind?: number; tags: string[][] }, who: string, post: string, isSigned: (event: NostrEvent) => boolean, address: string | null = null): boolean {
  if (receipt.kind !== 9735 || !who) return false;
  try {
    const request = JSON.parse(tagOf(receipt, 'description') ?? '') as NostrEvent;
    return request.kind === 9734 && (request.pubkey === who || isOwnHidden(request.pubkey, who)) && Array.isArray(request.tags)
      && (tagOf(request, 'e') === post || (address !== null && tagOf(request, 'a') === address)) && isSigned(request);
  } catch {
    return false;
  }
}

const receiptKeyKey = (pubkey: string) => `nostru:receiptKey:${pubkey}`;

// The user's own, for the background, which looks for news while Nostru is closed
export async function getReceiptKey(pubkey: string): Promise<ReceiptKey | null> {
  const kept = (await chrome.storage.local.get(receiptKeyKey(pubkey)))[receiptKeyKey(pubkey)] as Partial<ReceiptKey> | string | undefined;
  const saved = typeof kept === 'string' ? { key: kept, address: '' } : kept; // up to 0.1.63 only the key was kept
  return typeof saved?.key === 'string' && HEX.test(saved.key) && typeof saved.address === 'string' ? { key: saved.key, address: saved.address } : null;
}

export async function saveReceiptKey(pubkey: string, service: ReceiptKey | null): Promise<void> {
  const before = await getReceiptKey(pubkey);
  if (service && before?.key === service.key && before.address === service.address) return;
  if (service) await chrome.storage.local.set({ [receiptKeyKey(pubkey)]: { key: service.key, address: service.address } });
  else await chrome.storage.local.remove(receiptKeyKey(pubkey));
}
