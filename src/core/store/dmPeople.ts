import { sha256 } from '@noble/hashes/sha2.js';
import { bytesToHex } from '@noble/hashes/utils.js';
import { readSealed, writeSealed } from './sealedStore';

// Whose private messages are welcome. A group counts like a person, by its id (see roomId).
// NIP-17 hides from relays who writes to whom, so the list is encrypted here too,
// with the same secret as the scan key: the account's key or, with a signer app, Nostru's own key for talking to it.
export const dmPeopleKey = (pubkey: string) => `nostru:dmPeople:${pubkey}`;
export const DM_PEOPLE_LABEL = 'nostru:dm-people-v1';
const SHORT = 16; // hex digits are enough to tell people apart, and keep the list small
const MAX = 5000;

export interface DmPeople {
  follows: string[] | null; // null: not known yet
  accepted: string[];       // the user wrote to them, or let them in
  pinned: string[];         // whole ids, in the order they were pinned
  hidden: string[];         // groups that the user does not want to see
}

const NOBODY: DmPeople = { follows: null, accepted: [], pinned: [], hidden: [] };
export const shortId = (id: string) => (id.includes(',') ? `g${bytesToHex(sha256(new TextEncoder().encode(id)))}` : id).slice(0, SHORT);

export async function getDmPeople(pubkey: string, secretHex: string): Promise<DmPeople> {
  const plain = await readSealed(dmPeopleKey(pubkey), secretHex, DM_PEOPLE_LABEL);
  return plain ? { ...NOBODY, ...JSON.parse(plain) as Partial<DmPeople> } : NOBODY;
}

let last: Promise<unknown> = Promise.resolve(); // one after the other, so that no change is lost

function change(pubkey: string, secretHex: string, how: (before: DmPeople) => DmPeople): Promise<void> {
  const work = last.catch(() => { /* the next one starts anyway */ }).then(async () => {
    const before = await getDmPeople(pubkey, secretHex);
    const after = how(before);
    if (JSON.stringify(after) === JSON.stringify(before)) return;
    await writeSealed(pubkey, dmPeopleKey(pubkey), secretHex, DM_PEOPLE_LABEL, JSON.stringify(after));
  });
  last = work;
  return work;
}

const added = (list: string[], people: string[]) => [...new Set([...list, ...people.map(shortId)])].slice(-MAX);

export const acceptPeople = (pubkey: string, secretHex: string, people: string[]) =>
  change(pubkey, secretHex, before => ({ ...before, accepted: added(before.accepted, people) }));

export const keepFollows = (pubkey: string, secretHex: string, follows: string[]) =>
  change(pubkey, secretHex, before => ({ ...before, follows: added([], follows).sort() }));

// ids: all that a conversation is known by, its own one first (see rooms.ts)
export const pinRoom = (pubkey: string, secretHex: string, ids: string[], on: boolean) =>
  change(pubkey, secretHex, before => ({ ...before, pinned: [...before.pinned.filter(p => !ids.includes(p)), ...(on ? [ids[0]] : [])] }));

export const hideRoom = (pubkey: string, secretHex: string, ids: string[]) =>
  change(pubkey, secretHex, before => ({ ...before, hidden: added(before.hidden, ids), pinned: before.pinned.filter(p => !ids.includes(p)) }));

export const showHiddenRooms = (pubkey: string, secretHex: string) => change(pubkey, secretHex, before => ({ ...before, hidden: [] }));

export const isHidden = (people: DmPeople, ids: string[]) => ids.some(id => people.hidden.includes(shortId(id)));

// Someone the user surely knows, whose pictures may load at once
export function isTrusted(people: DmPeople, person: string): boolean {
  return !!people.follows?.includes(shortId(person)) || people.accepted.includes(shortId(person));
}

// Until the follow list was seen once, nobody counts as a stranger
export const isWelcome = (people: DmPeople, person: string) => people.follows === null || isTrusted(people, person);

// A group is welcome when the user wrote in it, let it in, or knows somebody who writes in it
export const isRoomWelcome = (people: DmPeople, ids: string[], writers: string[]) =>
  !isHidden(people, ids) && (ids.some(id => isWelcome(people, id)) || writers.some(writer => isTrusted(people, writer)));
