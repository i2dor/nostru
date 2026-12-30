import { nip59, verifyEvent, getEventHash, type NostrEvent } from 'nostr-tools';
import { deliver } from './socket';
import type { DmSigner } from './signer';
import type { DecryptedMessage, DmProtocol } from './types';

// What goes out: words, maybe as an answer; an emoji on a message; or taking back what one sent before
export type Outgoing =
  | { content: string; answerTo?: string }
  | { reaction: string; to: { id: string; from: string; protocol: DmProtocol } }
  | { takeBack: string[] };

function rumorOf(out: Outgoing, recipientPubkey: string): { kind: number; content: string; tags: string[][] } {
  const p = ['p', recipientPubkey];
  if ('reaction' in out) {
    return { kind: 7, content: out.reaction, tags: [['e', out.to.id], ['p', out.to.from], ['k', out.to.protocol === 'nip04' ? '4' : '14']] };
  }
  if ('takeBack' in out) return { kind: 5, content: '', tags: [...out.takeBack.map(id => ['e', id]), p] };
  return { kind: 14, content: out.content, tags: [p, ...(out.answerTo ? [['e', out.answerTo]] : [])] };
}

export interface SentMessage {
  message: DecryptedMessage;
  copyId: string;      // the event that holds the sender's own copy
  copySaved: boolean;
}

const TWO_DAYS = 2 * 24 * 60 * 60;
// Up to two days back, so that nobody sees when a message was written
const falseDate = () => Math.floor(Date.now() / 1000 - Math.random() * TWO_DAYS);

// The recipient's copy goes only to the relays they chose for messages (kind 10050), the sender's own copy only to
// the sender's relays. Nothing here signs in to the recipient's relays with the sender's key.
export async function sendNip17(
  signer: DmSigner,
  recipientPubkey: string,
  out: Outgoing,
  theirRelays: string[],
  myRelays: string[],
): Promise<SentMessage> {
  const myPubkey = signer.pubkey;
  const now = Math.floor(Date.now() / 1000);
  const rumor = { ...rumorOf(out, recipientPubkey), created_at: now, pubkey: myPubkey };
  const id = getEventHash(rumor);
  const text = JSON.stringify({ ...rumor, id });
  // Side by side, so that a signer app gets both copies at once
  const [forThem, forMe] = await Promise.all([recipientPubkey, myPubkey].map(async pubkey => {
    const seal = await signer.sign({ kind: 13, content: await signer.encrypt(pubkey, text, 'nip44'), tags: [], created_at: falseDate() });
    return nip59.createWrap(seal, pubkey) as NostrEvent;
  }));

  if (await deliver(theirRelays, forThem) === 0) {
    throw new Error('None of their message relays took it. Nothing was sent. Try again in a moment.');
  }
  const copySaved = await deliver(myRelays, forMe, signer.sign) > 0;
  return {
    message: { ...messageOf(rumor, id, myPubkey), to: recipientPubkey },
    copyId: forMe.id,
    copySaved,
  };
}

// What the outer envelope holds: the inner one, signed by the person who wrote the message. null: not a message.
export function readSeal(text: string): NostrEvent | null {
  try {
    const seal = JSON.parse(text) as NostrEvent;
    return seal.kind === 13 && verifyEvent(seal) ? seal : null;
  } catch {
    return null;
  }
}

function messageOf(rumor: { kind: number; pubkey: string; content: string; created_at: number; tags: string[][] }, id: string, myPubkey: string): DecryptedMessage {
  const others = new Set(rumor.tags.filter(t => t[0] === 'p' && t[1] && t[1] !== rumor.pubkey).map(t => t[1]));
  const named = rumor.tags.filter(t => t[0] === 'e' && t[1] && t[3] !== 'mention').map(t => t[1]);
  const about = rumor.kind === 5 ? named : named.slice(-1); // the last one is the nearest
  return {
    id,
    from: rumor.pubkey,
    to: [...others][0] ?? myPubkey,
    content: rumor.kind === 15 ? 'Sent a file. Nostru cannot open files in messages yet.' : rumor.content,
    timestamp: rumor.created_at,
    protocol: 'nip17',
    ...(others.size > 1 ? { toGroup: true } : {}),
    ...(rumor.kind === 7 ? { type: 'reaction' as const } : rumor.kind === 5 ? { type: 'deletion' as const } : {}),
    ...(about.length > 0 ? { about } : {}),
  };
}

// What the inner envelope holds: the message itself
export function readRumor(text: string, seal: NostrEvent, myPubkey: string): DecryptedMessage | null {
  try {
    const rumor = JSON.parse(text) as NostrEvent;

    // Whoever signed the envelope must be the one who wrote the message
    if (rumor.pubkey !== seal.pubkey) return null;

    // A missing id is calculated; a present but wrong one is rejected
    const rumorId = getEventHash(rumor);
    if (rumor.id && rumor.id !== rumorId) return null;

    // Messages (kind 14), files (15), reactions (7) and what someone takes back (5)
    if (![14, 15, 7, 5].includes(rumor.kind)) return null;
    return messageOf(rumor, rumorId, myPubkey);
  } catch {
    return null;
  }
}

export async function decryptNip17GiftWrap(wrap: NostrEvent, signer: DmSigner): Promise<DecryptedMessage | null> {
  try {
    const seal = readSeal(await signer.decrypt(wrap.pubkey, wrap.content, 'nip44'));
    return seal && readRumor(await signer.decrypt(seal.pubkey, seal.content, 'nip44'), seal, signer.pubkey);
  } catch {
    return null;
  }
}
