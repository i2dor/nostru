import { nip19 } from 'nostr-tools';
import { readGroupLink, type GroupLink } from './groups';
import { readInvoice } from '../wallet/invoice';
import { publicAddress } from '../relays/safe';
import { kindOf } from './kinds';
import type { DecryptedMessage } from './types';

export type Shared =
  | { type: 'event'; id: string; author?: string }
  | { type: 'address'; identifier: string; pubkey: string; kind: number }
  | { type: 'picture'; url: string }
  | { type: 'invoice'; code: string }
  | { type: 'group'; link: GroupLink };

// A post that is named on its own, not one inside the address of a website, the address of a picture, a Lightning invoice, or a link to a group
const LINK = /(?<=^|\s)(?:(?:nostr:)?((?:nevent|note|naddr)1[a-z0-9]+)|(https:\/\/[^\s/]+\/\S+\.(?:gif|jpe?g|png|webp|avif)(?:[?#]\S*)?)|(?:lightning:)?(lnbc[a-z0-9]{100,})|(https:\/\/nostru\.net\/#group=\S+))(?=$|\s)/gi;

function postIn(code: string): Shared | null {
  try {
    const decoded = nip19.decode(code);
    if (decoded.type === 'note') return { type: 'event', id: decoded.data };
    if (decoded.type === 'nevent') return { type: 'event', id: decoded.data.id, author: decoded.data.author };
    if (decoded.type === 'naddr') return { type: 'address', identifier: decoded.data.identifier, pubkey: decoded.data.pubkey, kind: decoded.data.kind };
  } catch { /* a code with a mistake stays in the text */ }
  return null;
}

// A private message: its own words, and the posts and pictures that came with it
export function readShared(content: string): { words: string; items: Shared[] } {
  const items: Shared[] = [];
  const words = content.replace(LINK, (whole, code?: string, url?: string, invoice?: string, group?: string) => {
    const link = group ? readGroupLink(group) : null;
    const item = group ? link && { type: 'group' as const, link } : invoice ? readInvoice(invoice) && { type: 'invoice' as const, code: invoice } : url ? publicAddress(url) && { type: 'picture' as const, url } : postIn(code!);
    if (!item) return whole;
    items.push(item);
    return '';
  });
  return items.length ? { words: words.trim(), items } : { words: content, items };
}

const isGif = (item: Shared) => item.type === 'picture' && /\.gif(?:[?#]|$)/i.test(item.url);

export function nameOf(items: Shared[]): string {
  if (items.every(item => item.type === 'invoice')) return items.length === 1 ? 'a Lightning invoice' : `${items.length} Lightning invoices`;
  if (items.every(item => item.type === 'group')) return 'an invitation to a group';
  if (items.length !== 1) return `${items.length} posts or pictures`;
  return isGif(items[0]) ? 'a GIF' : items[0].type === 'picture' ? 'a picture' : 'a post';
}

// One line for the list of conversations
export function previewOf({ content, file }: Pick<DecryptedMessage, 'content' | 'file'>): string {
  if (file) return `Sent a ${kindOf(file.type)}`;
  const { words, items } = readShared(content);
  return words || (items.length ? `Sent ${nameOf(items)}` : content);
}
