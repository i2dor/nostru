// Which news Nostru told about already. A date alone is not enough: the receipt of a zap often comes minutes after its
// date, or from one relay only, and what came later than it would hide it for good.
export const LATE_SECONDS = 24 * 3600;
const MAX_KNOWN = 2000;
const MAX_SHOWN = 200;

export interface Known { from: number; ids: string[] } // nothing before `from` is news

export const knownKey = (pubkey: string) => `notif_known:${pubkey}`;
export const shownKey = (pubkey: string) => `notif_shown:${pubkey}`;

export async function getKnown(pubkey: string): Promise<Known | null> {
  return ((await chrome.storage.local.get(knownKey(pubkey)))[knownKey(pubkey)] as Known | undefined) ?? null;
}

export async function addKnown(pubkey: string, before: Known, ids: string[]): Promise<void> {
  await chrome.storage.local.set({ [knownKey(pubkey)]: { from: before.from, ids: [...new Set([...before.ids, ...ids])].slice(-MAX_KNOWN) } });
}

// What was on the screen under Notifications. Kept apart, because the screen writes it and the background only reads it.
export async function getShown(pubkey: string): Promise<string[]> {
  return ((await chrome.storage.local.get(shownKey(pubkey)))[shownKey(pubkey)] as string[] | undefined) ?? [];
}

export async function setShown(pubkey: string, newestFirst: string[]): Promise<void> {
  await chrome.storage.local.set({ [shownKey(pubkey)]: newestFirst.slice(0, MAX_SHOWN) });
}

export const askFrom = (known: Known, lastSeen: number) => Math.max(known.from + 1, lastSeen - LATE_SECONDS);
