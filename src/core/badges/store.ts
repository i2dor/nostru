import type NDK from '@nostr-dev-kit/ndk';
import { MAKER } from '../feed/maker';
import { collect, type CollectUpdate } from '../events/collect';
import { DEFAULT_RELAYS } from '../ndk/config';
import { AWARD_KIND, NO_BADGES, WORN_KIND, merged, withAnswers, type BadgeState } from './badges';

const KEY = 'nostru:badges';
interface Kept { at?: number; state?: BadgeState }
const FRESH_MS = 30 * 60 * 1000;
const WAIT_MS = 8000;

// Everyone's badges fit in a few events of one account, so they are asked for together, and never person by person
let state: BadgeState = NO_BADGES;
let read: Promise<number> | null = null; // from the disk, once: when the relays last answered
let asking: Promise<boolean> | null = null;
const listeners = new Set<() => void>();

export const badgesNow = () => state;
export function watchBadges(listener: () => void): () => void {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

function take(next: BadgeState): void {
  state = next;
  for (const listener of listeners) listener();
}

function fromDisk(): Promise<number> {
  read ??= chrome.storage.local.get(KEY).then(found => {
    const kept = found[KEY] as { at: number; state: BadgeState } | undefined;
    if (!Array.isArray(kept?.state?.awards) || !kept.state.lists) return 0;
    take(kept.state);
    return kept.at;
  });
  return read;
}

// What another window of Nostru learned. Returns a function that ends it.
export function followDisk(): () => void {
  const listener = (changes: Record<string, chrome.storage.StorageChange>) => {
    const kept = changes[KEY]?.newValue as Kept | undefined;
    if (Array.isArray(kept?.state?.awards) && kept.state.lists) take(kept.state);
  };
  chrome.storage.local.onChanged.addListener(listener);
  return () => chrome.storage.local.onChanged.removeListener(listener);
}

// Another window of Nostru may have written there since: what it knows stays
async function toDisk(events: Parameters<typeof withAnswers>[1], at?: number): Promise<void> {
  const kept = (await chrome.storage.local.get(KEY))[KEY] as Kept | undefined;
  if (Array.isArray(kept?.state?.awards) && kept.state.lists) take(withAnswers(merged(state, kept.state), events));
  await chrome.storage.local.set({ [KEY]: { at: at ?? kept?.at ?? 0, state } });
}

const answers = (ndk: NDK, filters: Parameters<typeof collect>[1], relays: string[]) =>
  new Promise<CollectUpdate>(resolve => { collect(ndk, filters, relays, WAIT_MS, update => { if (update.done) resolve(update); }); });

// Where the badges are kept: at the user's own relays, and at those that everyone starts with
export function badgeRelays(own: string[]): string[] {
  const plain = (url: string) => url.replace(/\/+$/, '').toLowerCase();
  return Array.from(new Map([...own, ...DEFAULT_RELAYS].map(url => [plain(url), url])).values());
}

async function ask(ndk: NDK, own: string[]): Promise<boolean> {
  const relays = badgeRelays(own);
  const given = await answers(ndk, [{ kinds: [AWARD_KIND, 5] as number[], authors: [MAKER] }], relays);
  if (given.answered === 0 && given.events.length === 0) return false; // no connection: what was known stays
  take(withAnswers(state, given.events));
  const people = Array.from(new Set(state.awards.flatMap(award => award.people)));
  if (people.length > 0) take(withAnswers(state, (await answers(ndk, [{ kinds: [WORN_KIND] as number[], authors: people }], relays)).events));
  read = Promise.resolve(Date.now());
  await toDisk(given.events, Date.now());
  return true;
}

// True once the relays answered, or when they did so lately
export async function loadBadges(ndk: NDK, ownRelays: string[], now = false): Promise<boolean> {
  if (!now && Date.now() - await fromDisk() < FRESH_MS) return true;
  await fromDisk();
  asking ??= ask(ndk, ownRelays).finally(() => { asking = null; });
  return asking;
}

// What this device just published, before any relay repeats it
export function noteBadgeEvent(event: Parameters<typeof withAnswers>[1][number]): void {
  take(withAnswers(state, [event]));
  void toDisk([event]);
}
