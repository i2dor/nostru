import { finalizeEvent, getPublicKey, nip04, nip44, type EventTemplate, type NostrEvent } from 'nostr-tools';
import { hexToBytes } from '@noble/hashes/utils.js';

export type Cipher = 'nip04' | 'nip44';

// Whoever holds the account's key: Nostru itself, or a signer app that is asked for each step
export interface DmSigner {
  pubkey: string;
  sign(event: EventTemplate): Promise<NostrEvent>;
  encrypt(to: string, text: string, cipher: Cipher): Promise<string>;
  decrypt(from: string, text: string, cipher: Cipher): Promise<string>;
}

export function localDmSigner(privkeyHex: string): DmSigner {
  const key = hexToBytes(privkeyHex);
  return {
    pubkey: getPublicKey(key),
    sign: async event => finalizeEvent(event, key),
    encrypt: async (to, text, cipher) =>
      (cipher === 'nip04' ? nip04.encrypt(privkeyHex, to, text) : nip44.encrypt(text, nip44.getConversationKey(key, to))),
    decrypt: async (from, text, cipher) =>
      (cipher === 'nip04' ? nip04.decrypt(privkeyHex, from, text) : nip44.decrypt(text, nip44.getConversationKey(key, from))),
  };
}
