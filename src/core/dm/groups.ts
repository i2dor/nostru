import { sha256 } from '@noble/hashes/sha2.js';
import { bytesToHex, randomBytes } from '@noble/hashes/utils.js';
import { nip19 } from 'nostr-tools';

// NIP-17 knows a group only by the people in it, so with one more person it is another group. Nostru gives each group
// a name of its own, by chance, in every message. Other apps do not look at it.
export interface GroupSign {
  id: string;     // 32 hex digits
  from?: string;  // for a group that began without a sign: the print of the people it had, see printOf
}

export const GROUP_TAG = 'nostru-group';
const ADDED_TAG = 'nostru-added';
const JOIN_TAG = 'nostru-join';

const ID = /^[0-9a-f]{32}$/;
const PRINT = /^[0-9a-f]{64}$/;
const PUBKEY = /^[0-9a-f]{64}$/;

export const newSign = (from?: string): GroupSign => ({ id: bytesToHex(randomBytes(16)), ...(from ? { from } : {}) });

// The same for all of them, whoever looks
export const printOf = (everyone: string[]): string => bytesToHex(sha256(new TextEncoder().encode([...new Set(everyone)].sort().join())));

export const signTag = ({ id, from }: GroupSign): string[] => [GROUP_TAG, id, ...(from ? [from] : [])];
export const addedTags = (people: string[]): string[][] => people.map(person => [ADDED_TAG, person]);
export const joinTag = (token: string): string[] => [JOIN_TAG, token];

export function readGroupTags(tags: string[][]): { group?: GroupSign; added?: string[]; join?: string } {
  const sign = tags.find(t => t[0] === GROUP_TAG && ID.test(t[1] ?? ''));
  const added = [...new Set(tags.filter(t => t[0] === ADDED_TAG && PUBKEY.test(t[1] ?? '')).map(t => t[1]))];
  const join = tags.find(t => t[0] === JOIN_TAG && ID.test(t[1] ?? ''))?.[1];
  return {
    ...(sign ? { group: { id: sign[1], ...(PRINT.test(sign[2] ?? '') ? { from: sign[2] } : {}) } } : {}),
    ...(added.length ? { added } : {}),
    ...(join ? { join } : {}),
  };
}

// --- a link to a group ---

// It opens the page of Nostru, for whoever does not have it. What stands after # stays in the browser: no server gets it.
// It holds whom to ask and a word that this person knows, but neither the group nor who is in it.
export interface GroupLink { host: string; token: string }

const PLACE = 'https://nostru.net/#group=';
const LINK = /^https:\/\/nostru\.net\/#group=(npub1[02-9ac-hj-np-z]{58})\.([0-9a-f]{32})$/;

export const newToken = (): string => bytesToHex(randomBytes(16));
export const linkTo = ({ host, token }: GroupLink): string => `${PLACE}${nip19.npubEncode(host)}.${token}`;

export function readGroupLink(text: string): GroupLink | null {
  const found = LINK.exec(text.trim());
  if (!found) return null;
  try {
    const decoded = nip19.decode(found[1]);
    return decoded.type === 'npub' ? { host: decoded.data, token: found[2] } : null;
  } catch {
    return null;
  }
}
