import { sha256 } from '@noble/hashes/sha2.js';
import { bytesToHex } from '@noble/hashes/utils.js';
import { seal, unseal } from '../keys/seal';

// Whose private messages are welcome. A group counts like a person, by its id (see roomId).
// NIP-17 hides from relays who writes to whom, so the list is encrypted here too,
// with the same secret as the scan key: the account's key or, with a signer app, Nostru's own key for talking to it.
export const dmPeopleKey = (pubkey: string) => `nostru:dmPeople:${pubkey}`;
const LABEL = 'nostru:dm-people-v1';
const SHORT = 16; // hex digits are enough to tell people apart, and keep the list small
const MAX = 5000;

export interface DmPeople {
  follows: string[] | null; // null: not known yet
  accepted: string[];       // the user wrote to them, or let them in
  pinned: string[];         // whole ids, in the order they were pinned
  hidden: string[];         // groups that the user does not want to see
}

const NOBODY: DmPeople = { follows: null, accepted: [], pinned: [], hidden: [] };
const short = (id: string) => (id.includes(',') ? `g${bytesToHex(sha256(new TextEncoder().encode(id)))}` : id).slice(0, SHORT);

export async function getDmPeople(pubkey: string, secretHex: string): Promise<DmPeople> {
  const stored = (await chrome.storage.local.get(dmPeopleKey(pubkey)))[dmPeopleKey(pubkey)] as string | undefined;
  const plain = stored && await unseal(stored, secretHex, LABEL);
  return plain ? { ...NOBODY, ...JSON.parse(plain) as Partial<DmPeople> } : NOBODY;
}

let last: Promise<unknown> = Promise.resolve(); // one after the other, so that no change is lost

function change(pubkey: string, secretHex: string, how: (before: DmPeople) => DmPeople): Promise<void> {
  const work = last.catch(() => { /* the next one starts anyway */ }).then(async () => {
    const before = await getDmPeople(pubkey, secretHex);
    const after = how(before);
    if (JSON.stringify(after) === JSON.stringify(before)) return;
    await chrome.storage.local.set({ [dmPeopleKey(pubkey)]: await seal(JSON.stringify(after), secretHex, LABEL) });
  });
  last = work;
  return work;
}

const added = (list: string[], people: string[]) => [...new Set([...list, ...people.map(short)])].slice(-MAX);

export const acceptPeople = (pubkey: string, secretHex: string, people: string[]) =>
  change(pubkey, secretHex, before => ({ ...before, accepted: added(before.accepted, people) }));

export const keepFollows = (pubkey: string, secretHex: string, follows: string[]) =>
  change(pubkey, secretHex, before => ({ ...before, follows: added([], follows).sort() }));

export const pinPerson = (pubkey: string, secretHex: string, person: string, on: boolean) =>
  change(pubkey, secretHex, before => ({ ...before, pinned: [...before.pinned.filter(p => p !== person), ...(on ? [person] : [])] }));

export const hideRoom = (pubkey: string, secretHex: string, id: string) =>
  change(pubkey, secretHex, before => ({ ...before, hidden: added(before.hidden, [id]), pinned: before.pinned.filter(p => p !== id) }));

export const showHiddenRooms = (pubkey: string, secretHex: string) => change(pubkey, secretHex, before => ({ ...before, hidden: [] }));

export const isHidden = (people: DmPeople, id: string) => people.hidden.includes(short(id));

// Someone the user surely knows, whose pictures may load at once
export function isTrusted(people: DmPeople, person: string): boolean {
  return !!people.follows?.includes(short(person)) || people.accepted.includes(short(person));
}

// Until the follow list was seen once, nobody counts as a stranger
export const isWelcome = (people: DmPeople, person: string) => people.follows === null || isTrusted(people, person);

// A group is welcome when the user wrote in it, let it in, or knows somebody who writes in it
export const isRoomWelcome = (people: DmPeople, id: string, writers: string[]) =>
  !isHidden(people, id) && (isWelcome(people, id) || writers.some(writer => isTrusted(people, writer)));

// The account's key moves to a signer app, and with it what the list is encrypted with
export async function resealDmPeople(pubkey: string, oldSecretHex: string, newSecretHex: string): Promise<void> {
  const people = await getDmPeople(pubkey, oldSecretHex);
  if (people !== NOBODY) await chrome.storage.local.set({ [dmPeopleKey(pubkey)]: await seal(JSON.stringify(people), newSecretHex, LABEL) });
}
