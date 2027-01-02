import type { NostrEvent } from 'nostr-tools';
import { readInvoice } from '../wallet/invoice';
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

// A receipt of a zap to this person (NIP-57), or null for what cannot be one. The key is that of their wallet service.
export function readReceipt(receipt: { pubkey: string; tags: string[][] }, to: string, key: string | null, isSigned: (event: NostrEvent) => boolean): Receipt | null {
  try {
    const request = JSON.parse(tagOf(receipt, 'description') ?? '') as NostrEvent;
    if (request.kind !== 9734 || !Array.isArray(request.tags) || tagOf(request, 'p') !== to || tagOf(receipt, 'p') !== to || !isSigned(request)) return null;
    const msats = readInvoice(tagOf(receipt, 'bolt11') ?? '')?.msats;
    const asked = tagOf(request, 'amount');
    if (!msats || (asked !== undefined && Number(asked) !== msats)) return null;
    const hidden = isHidden(request);
    return { by: hidden ? null : request.pubkey, msats, words: String(request.content).trim(), sure: key !== null && receipt.pubkey === key, ...(hidden ? { request } : {}) };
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
export async function getReceiptKey(pubkey: string): Promise<string | null> {
  const saved = (await chrome.storage.local.get(receiptKeyKey(pubkey)))[receiptKeyKey(pubkey)];
  return typeof saved === 'string' && HEX.test(saved) ? saved : null;
}

export async function saveReceiptKey(pubkey: string, key: string | null): Promise<void> {
  if (await getReceiptKey(pubkey) === key) return;
  if (key) await chrome.storage.local.set({ [receiptKeyKey(pubkey)]: key });
  else await chrome.storage.local.remove(receiptKeyKey(pubkey));
}
