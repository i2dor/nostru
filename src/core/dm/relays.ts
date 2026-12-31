import type NDK from '@nostr-dev-kit/ndk';
import type { NostrEvent } from 'nostr-tools';
import { askRelay } from '../events/askRelay';
import { fetchLatestEvent, onPublished } from '../events/fetch';
import { DEFAULT_RELAYS } from '../ndk/config';
import { safeRelay } from '../relays/safe';
import type { DmProtocol, Reaction, TalkMessage } from './types';

export { safeRelay };

export const MESSAGE_RELAYS_KIND = 10050;
export const MAX_OWN_RELAYS = 3;
const MAX_RELAYS = 5; // of someone else's list, so that nobody can send us to a hundred servers
const ASK_MS = 6000;
const FRESH_MS = 10 * 60_000;

// 'none': the list does not exist or is empty. 'uncertain': too few relays answered to say so.
export type MessageRelays = string[] | 'none' | 'uncertain';

export interface PeerRelays {
  list: MessageRelays;
  reads: string[]; // where they read, by their general relay list (kind 10002)
}

function pick(urls: (string | undefined)[], max: number): string[] {
  return [...new Set(urls.map(safeRelay).filter(url => url !== null))].slice(0, max);
}

export function relaysIn(tags: string[][]): string[] {
  return pick(tags.filter(t => t[0] === 'relay').map(t => t[1]), MAX_RELAYS);
}

// What to tick for someone who has no list yet: the free relays that Nostru starts with come before the user's other
// ones, since many paid relays are connected and still refuse messages. `up`: those connected now.
export function firstPicks(mine: string[], up: Set<string | null>): string[] {
  const free = pick([...DEFAULT_RELAYS], DEFAULT_RELAYS.length);
  const ready = mine.filter(url => up.has(url));
  return [...ready.filter(url => free.includes(url)), ...ready.filter(url => !free.includes(url))].slice(0, MAX_OWN_RELAYS);
}

type TaggedEvent = Pick<NostrEvent, 'tags'> & { created_at?: number };

const toList = (event: TaggedEvent): MessageRelays => {
  const relays = relaysIn(event.tags);
  return relays.length ? relays : 'none';
};

// Asks these relays directly and gives the newest answer
export function askThese(urls: string[], kind: number, author: string): Promise<{ event: NostrEvent | null; answered: number }> {
  return new Promise(resolve => {
    let event: NostrEvent | null = null;
    let answered = 0;
    let stops: (() => void)[] = [];
    const finish = () => {
      clearTimeout(timer);
      for (const stop of stops) stop();
      resolve({ event, answered });
    };
    const timer = setTimeout(finish, ASK_MS);
    stops = urls.map(url => askRelay(
      url,
      { kinds: [kind], authors: [author] },
      found => { if (!event || found.created_at > event.created_at) event = found; },
      () => { if (++answered === urls.length) finish(); },
    ));
  });
}

const known = new Map<string, { at: number; peer: PeerRelays }>();
const plain = (url: string) => url.replace(/\/+$/, '').toLowerCase();

export function forgetMessageRelays(pubkey: string): void {
  known.delete(pubkey);
}

onPublished((pubkey, kind) => { if (kind === MESSAGE_RELAYS_KIND || kind === 10002) forgetMessageRelays(pubkey); });

// Finds where someone receives private messages (NIP-17). Their list may be only on the relays they write to, so
// those are asked too when ours do not have it.
export async function findMessageRelays(ndk: NDK, pubkey: string): Promise<PeerRelays> {
  const before = known.get(pubkey);
  if (before && Date.now() - before.at < FRESH_MS) return before.peer;

  const [messages, general] = await Promise.all([
    fetchLatestEvent(ndk, { kinds: [MESSAGE_RELAYS_KIND], authors: [pubkey] }),
    fetchLatestEvent(ndk, { kinds: [10002], authors: [pubkey] }),
  ]);
  const generalTags = general.status === 'found' ? general.event.tags.filter(t => t[0] === 'r') : [];
  const peer: PeerRelays = {
    list: messages.status === 'found' ? toList(messages.event) : messages.status === 'not_found' ? 'none' : 'uncertain',
    reads: pick(generalTags.filter(t => t[2] !== 'write').map(t => t[1]), MAX_RELAYS),
  };
  if (messages.status !== 'found') {
    const asked = new Set([...ndk.pool.relays.values()].map(relay => plain(relay.url)));
    const theirs = pick(generalTags.filter(t => t[2] !== 'read').map(t => t[1]), MAX_RELAYS).filter(url => !asked.has(plain(url)));
    if (theirs.length) {
      const { event, answered } = await askThese(theirs, MESSAGE_RELAYS_KIND, pubkey);
      if (event) peer.list = toList(event);
      else peer.list = answered ? 'none' : 'uncertain'; // the list could be exactly on the silent ones
    }
  }
  if (peer.list !== 'uncertain') known.set(pubkey, { at: Date.now(), peer });
  return peer;
}

// How the next message goes out. 'ask': the other person can only get the old kind, which shows relays who writes
// to whom, so the user decides first.
export function choosePath(messages: (Pick<TalkMessage, 'from' | 'protocol'> & { reactions?: Reaction[] })[], peerPubkey: string, list: MessageRelays): DmProtocol | 'ask' {
  const newest = [...messages].reverse();
  const theirs = newest.find(m => m.from === peerPubkey)?.protocol;
  const switched = newest[0]?.from !== peerPubkey && newest[0]?.protocol === 'nip17';
  // Reactions exist only in the new kind, so their app can read it
  if (Array.isArray(list) && messages.some(m => m.reactions?.some(r => r.from === peerPubkey))) return 'nip17';
  if (theirs === 'nip04' && !(switched && Array.isArray(list))) return 'nip04'; // answer in the way their app can read
  if (Array.isArray(list)) return 'nip17';
  // They never answered, and the user already chose the old kind for this person
  if (!theirs && newest[0]?.protocol === 'nip04') return 'nip04';
  return 'ask';
}
