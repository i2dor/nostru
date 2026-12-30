import { deliver } from './socket';
import type { DmSigner } from './signer';
import type { DecryptedMessage } from './types';

// The old kind of message. The text is encrypted, but every relay sees who writes to whom and when.
export async function sendNip04(
  signer: DmSigner,
  recipientPubkey: string,
  content: string,
  relays: string[],
): Promise<DecryptedMessage> {
  const event = await signer.sign({
    kind: 4,
    content: await signer.encrypt(recipientPubkey, content, 'nip04'),
    tags: [['p', recipientPubkey]],
    created_at: Math.floor(Date.now() / 1000),
  });
  if (await deliver(relays, event, signer.sign) === 0) {
    throw new Error('No relay took the message. Nothing was sent. Try again in a moment.');
  }
  return { id: event.id, from: signer.pubkey, to: recipientPubkey, content, timestamp: event.created_at, protocol: 'nip04' };
}

type OldMessage = { id: string; pubkey: string; content: string; created_at: number; tags: string[][] };

// Fails when the signer does not open it
export async function openNip04(event: OldMessage, signer: DmSigner): Promise<DecryptedMessage> {
  const isSent = event.pubkey === signer.pubkey;
  const otherPubkey = isSent
    ? (event.tags.find(t => t[0] === 'p')?.[1] ?? '')
    : event.pubkey;
  return {
    id: event.id,
    from: event.pubkey,
    to: isSent ? otherPubkey : signer.pubkey,
    content: await signer.decrypt(otherPubkey, event.content, 'nip04'),
    timestamp: event.created_at,
    protocol: 'nip04',
  };
}

export function decryptNip04(event: OldMessage, signer: DmSigner): Promise<DecryptedMessage | null> {
  return openNip04(event, signer).catch(() => null);
}
