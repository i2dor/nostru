import type NDK from '@nostr-dev-kit/ndk';
import { NDKEvent, NDKRelaySet } from '@nostr-dev-kit/ndk';
import { nip44, nip59, getPublicKey, verifyEvent, getEventHash, type NostrEvent } from 'nostr-tools';
import { hexToBytes } from '@noble/hashes/utils.js';
import { DEFAULT_RELAYS } from '../ndk/config';
import type { DecryptedMessage } from './types';

export async function sendNip17(
  ndk: NDK,
  privkeyHex: string,
  recipientPubkey: string,
  content: string,
): Promise<void> {
  const privkey = hexToBytes(privkeyHex);
  const myPubkey = getPublicKey(privkey);
  const template = { kind: 14, content, tags: [['p', recipientPubkey]] };

  const wrapForRecipient = nip59.wrapEvent(template, privkey, recipientPubkey);
  const wrapForSelf = nip59.wrapEvent(template, privkey, myPubkey);

  // Bypass outbox model: gift wraps use ephemeral keys with no NIP-65, so
  // NDK would route to zero relays without an explicit set.
  const relaySet = NDKRelaySet.fromRelayUrls([...DEFAULT_RELAYS], ndk);
  await Promise.all([
    new NDKEvent(ndk, wrapForRecipient as NostrEvent).publish(relaySet),
    new NDKEvent(ndk, wrapForSelf as NostrEvent).publish(relaySet),
  ]);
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

    // Step 7: Only accept kind 14 DM rumors
    if (rumor.kind !== 14) return null;

    const to = rumor.tags.find(t => t[0] === 'p')?.[1] ?? myPubkey;
    return {
      id: rumorId,
      from: rumor.pubkey,
      to,
      content: rumor.content,
      timestamp: rumor.created_at,
      protocol: 'nip17',
    };
  } catch {
    return null;
  }
}
