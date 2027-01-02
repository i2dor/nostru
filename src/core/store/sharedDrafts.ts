import { alone } from './alone';

// Which drafts are on the user's relays too (see core/drafts/share.ts). The relays know the same about them, so this is not encrypted.
const START = 'nostru:sharedDrafts:';
export const sharedDraftsKey = (pubkey: string) => `${START}${pubkey}`;

export interface Copy {
  mark: string; // of what both sides had last. Empty: it is deleted there.
  seen: number; // the date of the newest copy there that is known here, in seconds
  v?: Versions; // how often each computer changed what is known here
  sent?: string; // the event, when it was this computer that sent it
  tell?: true; // it goes out once more, unchanged, so that the others learn what this computer knows
  large?: string; // the mark of a version that is too long for relays
}

export type Versions = Record<string, number>; // by the name of the computer, see SharedDrafts.pc

export interface SharedDrafts {
  on: boolean;
  copies: Record<string, Copy>; // by the id of the draft
  gone: string[];               // deleted here, and not yet there
  pc?: string;                  // a name for this computer, made up
  relays?: string[];            // where copies were sent, to have them deleted there one day
  full?: string[];              // the relays that have all of it
  odd?: string[];               // copies with a date far ahead, which were looked at already
}

const NONE: SharedDrafts = { on: false, copies: {}, gone: [] };

export async function getSharedDrafts(pubkey: string): Promise<SharedDrafts> {
  const key = sharedDraftsKey(pubkey);
  return { ...NONE, ...(await chrome.storage.local.get(key))[key] as Partial<SharedDrafts> | undefined };
}

export const changeShared = (pubkey: string, how: (before: SharedDrafts) => SharedDrafts) => alone('nostru:sharedDrafts', async () => {
  const before = await getSharedDrafts(pubkey);
  const after = how(before);
  if (after !== before) await chrome.storage.local.set({ [sharedDraftsKey(pubkey)]: after });
});

export const setCopy = (pubkey: string, id: string, copy: Copy) =>
  changeShared(pubkey, before => ({ ...before, copies: { ...before.copies, [id]: copy }, gone: before.gone.filter(other => other !== id || copy.mark !== '') }));

// It was deleted here while another computer changed it, so it comes back
export const notGone = (pubkey: string, id: string) =>
  changeShared(pubkey, before => (before.gone.includes(id) ? { ...before, gone: before.gone.filter(other => other !== id) } : before));

// The user deleted them, or they went out. Said here at once, and to the relays when they can be reached: only what is
// written down here is ever deleted there, never what merely is not found.
export const noteGone = (pubkey: string, ids: string[]) => changeShared(pubkey, before => {
  const there = ids.filter(id => before.copies[id]?.mark && !before.gone.includes(id));
  return there.length ? { ...before, gone: [...before.gone, ...there] } : before;
});
