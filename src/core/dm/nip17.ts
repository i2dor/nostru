import { nip44, nip59, getPublicKey, verifyEvent, getEventHash, type NostrEvent } from 'nostr-tools';
import { hexToBytes } from '@noble/hashes/utils.js';
import { deliver } from './socket';
import type { DecryptedMessage } from './types';

export interface SentMessage {
  message: DecryptedMessage;
  copyId: string;      // the event that holds the sender's own copy
  copySaved: boolean;
}

// The recipient's copy goes only to the relays they chose for messages (kind 10050), the sender's own copy only to
// the sender's relays. Nothing here signs in to the recipient's relays with the sender's key.
export async function sendNip17(
  privkeyHex: string,
  recipientPubkey: string,
  content: string,
  theirRelays: string[],
  myRelays: string[],
): Promise<SentMessage> {
  const privkey = hexToBytes(privkeyHex);
  const myPubkey = getPublicKey(privkey);
  const now = Math.floor(Date.now() / 1000);
  const rumor = nip59.createRumor({ kind: 14, content, tags: [['p', recipientPubkey]], created_at: now }, privkey);
  const wrapFor = (pubkey: string) => nip59.createWrap(nip59.createSeal(rumor, privkey, pubkey), pubkey) as NostrEvent;

  if (await deliver(theirRelays, wrapFor(recipientPubkey)) === 0) {
    throw new Error('None of their message relays took it. Nothing was sent. Try again in a moment.');
  }
  const copy = wrapFor(myPubkey);
  const copySaved = await deliver(myRelays, copy, privkey) > 0;
  return {
    message: { id: rumor.id, from: myPubkey, to: recipientPubkey, content, timestamp: now, protocol: 'nip17' },
    copyId: copy.id,
    copySaved,
  };
}

export function decryptNip17GiftWrap(
  wrap: NostrEvent,
  privkeyHex: string,
  myPubkey: string,
): DecryptedMessage | null {
  try {
    const privkey = hexToBytes(privkeyHex);

    // Step 1: Decrypt gift wrap to get seal JSON
    const sealConvKey = nip44.getConversationKey(privkey, wrap.pubkey);
    const sealJson = nip44.decrypt(wrap.content, sealConvKey);
    const seal = JSON.parse(sealJson) as NostrEvent;

    // Step 2: Seal must be kind 13
    if (seal.kind !== 13) return null;

    // Step 3: Verify seal signature
    if (!verifyEvent(seal)) return null;

    // Step 4: Decrypt seal to get rumor JSON
    const rumorConvKey = nip44.getConversationKey(privkey, seal.pubkey);
    const rumorJson = nip44.decrypt(seal.content, rumorConvKey);
    const rumor = JSON.parse(rumorJson) as NostrEvent;

    // Step 5: Rumor pubkey must match seal pubkey (sender authenticity)
    if (rumor.pubkey !== seal.pubkey) return null;

    // Step 6: Verify rumor id (integrity check)
    // Missing id is accepted (calculate it); a present but wrong id is rejected.
    if (rumor.id && getEventHash(rumor) !== rumor.id) return null;
    const rumorId = rumor.id || getEventHash(rumor); // '' is treated as missing

    // Step 7: Only accept messages (kind 14) and files (kind 15)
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
