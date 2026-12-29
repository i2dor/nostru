import { nip04, finalizeEvent, getPublicKey } from 'nostr-tools';
import { hexToBytes } from '@noble/hashes/utils.js';
import { deliver } from './socket';
import type { DecryptedMessage } from './types';

// The old kind of message. The text is encrypted, but every relay sees who writes to whom and when.
export async function sendNip04(
  privkeyHex: string,
  recipientPubkey: string,
  content: string,
  relays: string[],
): Promise<DecryptedMessage> {
  const privkey = hexToBytes(privkeyHex);
  const encrypted = await nip04.encrypt(privkeyHex, recipientPubkey, content);
  const event = finalizeEvent({
    kind: 4,
    content: encrypted,
    tags: [['p', recipientPubkey]],
    created_at: Math.floor(Date.now() / 1000),
  }, privkey);
  if (await deliver(relays, event, privkey) === 0) {
    throw new Error('No relay took the message. Nothing was sent. Try again in a moment.');
  }
  return { id: event.id, from: getPublicKey(privkey), to: recipientPubkey, content, timestamp: event.created_at, protocol: 'nip04' };
}

export async function decryptNip04(
  event: { id: string; pubkey: string; content: string; created_at: number; tags: string[][] },
  myPubkey: string,
  privkeyHex: string,
): Promise<DecryptedMessage | null> {
  try {
    const isSent = event.pubkey === myPubkey;
    const otherPubkey = isSent
      ? (event.tags.find(t => t[0] === 'p')?.[1] ?? '')
      : event.pubkey;
    const decrypted = await nip04.decrypt(privkeyHex, otherPubkey, event.content);
    const to = isSent ? otherPubkey : myPubkey;
    return {
      id: event.id,
      from: event.pubkey,
      to,
      content: decrypted,
      timestamp: event.created_at,
      protocol: 'nip04',
    };
  } catch {
    return null;
  }
}
