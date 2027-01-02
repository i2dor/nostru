import { profileFromEvent, type NDKEvent, type NDKUserProfile } from '@nostr-dev-kit/ndk';
import { onPublished } from '../events/fetch';
import { cleanProfile } from './cleanProfile';

const MAX_KEPT = 5000;

export interface Kept { at: number; id: string; profile: NDKUserProfile }
const kept = new Map<string, Kept>(); // as long as Nostru is open, so a face that was seen is there at once the next time

const watchers = new Map<string, Set<() => void>>();

export const knownProfile = (pubkey: string): NDKUserProfile | null => kept.get(pubkey)?.profile ?? null;
export const personOf = (pubkey: string): Kept | undefined => kept.get(pubkey);
export const seenPeople = (): string[] => [...kept.keys()];

// Keeps the newest version of a profile, whatever order the relays send them in. False when there is nothing new in it.
export function takeProfile(event: NDKEvent): boolean {
  const at = event.created_at ?? 0;
  const before = kept.get(event.pubkey);
  if (before && (at < before.at || (at === before.at && event.id >= before.id))) return false;
  let profile: NDKUserProfile;
  try {
    profile = cleanProfile(profileFromEvent(event));
  } catch {
    return false; // not a profile that can be read
  }
  kept.delete(event.pubkey);
  kept.set(event.pubkey, { at, id: event.id, profile });
  if (kept.size > MAX_KEPT) kept.delete(kept.keys().next().value!);
  for (const tell of watchers.get(event.pubkey) ?? []) tell();
  return true;
}

// The names and faces that were kept from the last time. What is known already is at least as new.
export function rememberPeople(people: Record<string, Kept>): void {
  for (const [pubkey, person] of Object.entries(people)) {
    if (kept.has(pubkey)) continue;
    try { kept.set(pubkey, { ...person, profile: cleanProfile(person.profile) }); } catch { continue; } // an older version may have kept it
    for (const tell of watchers.get(pubkey) ?? []) tell();
  }
}

// Calls back whenever a newer version of this profile is known
export function watchProfile(pubkey: string, tell: () => void): () => void {
  const all = watchers.get(pubkey) ?? new Set();
  watchers.set(pubkey, all.add(tell));
  return () => {
    all.delete(tell);
    if (all.size === 0 && watchers.get(pubkey) === all) watchers.delete(pubkey);
  };
}

onPublished((_pubkey, kind, event) => { if (kind === 0) takeProfile(event); });
