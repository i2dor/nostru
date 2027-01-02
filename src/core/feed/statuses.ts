import { statusOf, type Status, type StatusSort } from '../events/status';

const MAX_KEPT = 2000;

export type Statuses = Partial<Record<StatusSort, Status>>;
const kept = new Map<string, Statuses>(); // as long as Nostru is open
const watchers = new Map<string, Set<() => void>>();

export const knownStatuses = (pubkey: string): Statuses | null => kept.get(pubkey) ?? null;

// Keeps the newest of each sort, whatever order the relays send them in. An empty one stays too, or an older one would come back.
export function takeStatus(event: { id?: string; pubkey: string; kind?: number; created_at?: number; content: string; tags: string[][] }): void {
  const status = statusOf(event);
  if (!status) return;
  const before = kept.get(event.pubkey);
  const old = before?.[status.sort];
  if (old && (status.at < old.at || (status.at === old.at && status.id >= old.id))) return;
  kept.delete(event.pubkey);
  kept.set(event.pubkey, { ...before, [status.sort]: status });
  if (kept.size > MAX_KEPT) kept.delete(kept.keys().next().value!);
  for (const tell of watchers.get(event.pubkey) ?? []) tell();
}

// Whose statuses stand under the names in posts: the user and the people that they follow. Others could write anything there.
let near: ReadonlySet<string> = new Set();
export const isNear = (pubkey: string): boolean => near.has(pubkey);
export function setNear(people: string[]): void {
  near = new Set(people);
  for (const all of watchers.values()) for (const tell of all) tell();
}

// Calls back whenever this person has a newer one
export function watchStatuses(pubkey: string, tell: () => void): () => void {
  const all = watchers.get(pubkey) ?? new Set();
  watchers.set(pubkey, all.add(tell));
  return () => {
    all.delete(tell);
    if (all.size === 0 && watchers.get(pubkey) === all) watchers.delete(pubkey);
  };
}
