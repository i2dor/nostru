import type { NostrEvent } from 'nostr-tools';
import { isOver } from './expiry';
import { addSeenMessages, getMessageRelays, getSeenMessages } from '../store/messages';
import { decryptNip17GiftWrap } from './nip17';
import type { DecryptedMessage } from './types';
import { localDmSigner } from './signer';
import { listenForWraps } from './socket';
import { hexToBytes } from '@noble/hashes/utils.js';

const WAIT_MS = 8000;
const BACK_SECONDS = 2 * 24 * 3600 + 3600; // the dates inside go back up to two days
const MAX_ASKED = 5;

function wrapsFrom(url: string, pubkey: string, key: Uint8Array | null, since: number): Promise<NostrEvent[]> {
  return new Promise(resolve => {
    const wraps: NostrEvent[] = [];
    let stop = () => {};
    const finish = () => {
      clearTimeout(timer);
      stop();
      resolve(wraps);
    };
    const timer = setTimeout(finish, WAIT_MS);
    stop = listenForWraps(url, pubkey, key, since, { onEvent: wrap => { wraps.push(wrap); }, onStored: finish, onGone: finish });
  });
}

// Where private messages for the user may lie
export async function messageRelays(pubkey: string, relays: string[]): Promise<string[]> {
  return [...new Set([...await getMessageRelays(pubkey), ...relays.slice(0, 3)].map(url => url.replace(/\/$/, '')))].slice(0, MAX_ASKED);
}

export const messagesSince = () => Math.floor(Date.now() / 1000) - BACK_SECONDS;

// How many new private messages (NIP-17) came since the last look. With the account open, the user's own copies,
// messages from blocked people and things that are not messages are left out. With the account locked nobody can
// tell them apart, except for the copies that this Nostru sent.
export async function countNewMessages(pubkey: string, privkeyHex: string | null, relays: string[], blocked: Set<string>, isWelcome?: (message: DecryptedMessage) => boolean): Promise<number> {
  const key = privkeyHex ? hexToBytes(privkeyHex) : null;
  const since = messagesSince();
  const found = (await Promise.all((await messageRelays(pubkey, relays)).map(url => wrapsFrom(url, pubkey, key, since)))).flat();
  return countAmong(found, pubkey, privkeyHex, blocked, isWelcome, true);
}

// The same for envelopes that are here already. One after the other: a relay can hand one over while the others are
// asked about it. Only a look at all relays may be the first one (`learns`): what it finds is old.
let turn: Promise<unknown> = Promise.resolve();
export function countAmong(...args: Parameters<typeof count>): Promise<number> {
  const counted = turn.catch(() => { /* the next one starts anyway */ }).then(() => count(...args));
  turn = counted;
  return counted;
}

async function count(found: NostrEvent[], pubkey: string, privkeyHex: string | null, blocked: Set<string>, isWelcome: (message: DecryptedMessage) => boolean = () => true, learns = false): Promise<number> {
  const seen = await getSeenMessages(pubkey);
  if (!seen && !learns) return 0;
  const fresh = new Map(found.filter(wrap => !seen?.includes(wrap.id)).map(wrap => [wrap.id, wrap]));
  if (fresh.size > 0 || !seen) await addSeenMessages(pubkey, [...fresh.keys()]);
  if (!seen) return 0; // the first look only learns what is already there
  if (!privkeyHex) return fresh.size;
  const signer = localDmSigner(privkeyHex);
  const messages = await Promise.all([...fresh.values()].map(wrap => decryptNip17GiftWrap(wrap, signer)));
  return messages.filter(message => message && !message.type && !message.edited && !isOver(message.expires) && message.from !== pubkey && !blocked.has(message.from) && isWelcome(message)).length;
}
