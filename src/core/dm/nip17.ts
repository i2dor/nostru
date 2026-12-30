import { nip59, verifyEvent, getEventHash, type NostrEvent } from 'nostr-tools';
import { deliver } from './socket';
import type { DmSigner } from './signer';
import type { DecryptedMessage } from './types';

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
  content: string,
  theirRelays: string[],
  myRelays: string[],
): Promise<SentMessage> {
  const myPubkey = signer.pubkey;
  const now = Math.floor(Date.now() / 1000);
  const rumor = { kind: 14, content, tags: [['p', recipientPubkey]], created_at: now, pubkey: myPubkey };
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
    message: { id, from: myPubkey, to: recipientPubkey, content, timestamp: now, protocol: 'nip17' },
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

// What the inner envelope holds: the message itself
export function readRumor(text: string, seal: NostrEvent, myPubkey: string): DecryptedMessage | null {
  try {
    const rumor = JSON.parse(text) as NostrEvent;

    // Whoever signed the envelope must be the one who wrote the message
    if (rumor.pubkey !== seal.pubkey) return null;

    // A missing id is calculated; a present but wrong one is rejected
    const rumorId = getEventHash(rumor);
    if (rumor.id && rumor.id !== rumorId) return null;

    // Only messages (kind 14) and files (kind 15)
    if (rumor.kind !== 14 && rumor.kind !== 15) return null;

    const others = new Set(rumor.tags.filter(t => t[0] === 'p' && t[1] && t[1] !== rumor.pubkey).map(t => t[1]));
    const to = [...others][0] ?? myPubkey;
    return {
      id: rumorId,
      from: rumor.pubkey,
      to,
      content: rumor.kind === 15 ? 'Sent a file. Nostru cannot open files in messages yet.' : rumor.content,
      timestamp: rumor.created_at,
      protocol: 'nip17',
      ...(others.size > 1 ? { toGroup: true } : {}),
    };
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
