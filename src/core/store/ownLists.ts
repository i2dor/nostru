// The mute list and the bookmarks as they were last seen on the relays, to tell what another app added or took out since
export type OwnList = 'mutes' | 'bookmarks';

export interface SeenList {
  id: string;
  at: number;
  items: string[];
  open: number; // how many of them everyone can read
}

const NAMES: Record<OwnList, string> = { mutes: 'nostru:ownMutes', bookmarks: 'nostru:ownBookmarks' };
export const ownListKey = (pubkey: string, list: OwnList) => `${NAMES[list]}:${pubkey}`;

export async function getSeenList(pubkey: string, list: OwnList): Promise<SeenList | null> {
  const key = ownListKey(pubkey, list);
  return ((await chrome.storage.local.get(key))[key] as SeenList | undefined) ?? null;
}

// Brings here what the list on the relays has, and remembers it
export async function takeOwnList(pubkey: string, list: OwnList, now: SeenList): Promise<void> {
  const [here, before] = [`${list}:${pubkey}`, ownListKey(pubkey, list)];
  const saved = await chrome.storage.local.get([here, before]);
  const items = mergeList((saved[here] as string[] | undefined) ?? [], now.items, (saved[before] as SeenList | undefined)?.items ?? null);
  await chrome.storage.local.set({ [here]: items, [before]: now });
}

// What the user has here, with what changed elsewhere since the last look. The first time nothing is taken out.
export function mergeList(here: string[], now: string[], before: string[] | null): string[] {
  const gone = new Set((before ?? []).filter(item => !now.includes(item)));
  const known = new Set(before ?? []);
  return Array.from(new Set([...here.filter(item => !gone.has(item)), ...now.filter(item => !known.has(item))]));
}
