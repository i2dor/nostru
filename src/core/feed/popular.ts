import type NDK from '@nostr-dev-kit/ndk';
import { collect } from '../events/collect';
import { collectFollowLists } from './wot';

// The account of the person who makes Nostru. Always offered first, and labeled as such.
export const MAKER = 'f06f5ead66e65a7d53370965a6ad3708a45e8a94733833b440d2ea4d46206678';

// Offered to everyone in the first list, among the popular accounts
export const RECOMMENDED = [
  '9e30e940238cd9ebebc6328176dd4d109812129442f2a6c38727fc66fa7ea90a', // Lucas Ontivero
];

// Well-known people on Nostr. An account is popular when at least three of them follow it.
export const WELL_KNOWN = [
  '82341f882b6eabcd2ba7f1ef90aad961cf074af15b9ef44a09f9d2a8fbfbe6a2', // jack
  '3bf0c63fcb93463407af97a5e5ee64fa883d107ef9e558472c4eb9aaaefa459d', // fiatjaf
  '6e468422dfb74a5738702a8823b9b28168abab8655faacb6853cd0ee15deee93', // Gigi
  '32e1827635450ebb3c5a7d12c1f8e7b2b514439ac10a67eef3d9fd9c5c68e245', // jb55
  '50d94fc2d8580c682b071a542f8b1e31a200b0508bab95a33bef0855df281d63', // calle
  'fa984bd7dbb282f07e16e7ae87b26a2a7b9b90b7246a44771f0cf5ae58018f52', // Pablo
  '97c70a44366a6535c145b333f973ea86dfdc2d7a99da618c40c64705ad98e322', // hodlbod
  'd61f3bc5b3eb4400efdae6169a5c17cabf3246b514361de939ce4a1a0da6ef4a', // miljan
  'e1ff3bfdd4e40315959b08b4fcc8245eaa514637e1d4ec2ae166b743341be1af', // Ben Carman
];

const MIN_FOLLOWERS = 3;
const MAX_POPULAR = 250;
const ENOUGH = 30;
const CACHE_KEY = 'nostru:popular';
const CACHE_MS = 24 * 60 * 60 * 1000;

export function rankPopular(lists: Map<string, string[]>): string[] {
  const score = new Map<string, number>();
  for (const list of lists.values()) {
    for (const pk of new Set(list)) score.set(pk, (score.get(pk) ?? 0) + 1);
  }
  return Array.from(score.keys())
    .filter(pk => (score.get(pk) ?? 0) >= MIN_FOLLOWERS)
    .sort((a, b) => (score.get(b) ?? 0) - (score.get(a) ?? 0))
    .slice(0, MAX_POPULAR);
}

// Never empty: without an answer from the relays it is the well-known people themselves
export async function loadPopular(ndk: NDK, relayUrls: string[]): Promise<string[]> {
  const cached = (await chrome.storage.local.get(CACHE_KEY))[CACHE_KEY] as { pubkeys: string[]; timestamp: number } | undefined;
  if (cached && Date.now() - cached.timestamp < CACHE_MS) return cached.pubkeys;
  const lists = await new Promise<Map<string, string[]>>(resolve => {
    collect(ndk, [{ kinds: [3], authors: WELL_KNOWN }], relayUrls, 6000, u => {
      if (u.done) resolve(collectFollowLists(u.events));
    });
  });
  const pubkeys = rankPopular(lists);
  if (pubkeys.length < ENOUGH) return Array.from(new Set([...WELL_KNOWN, ...pubkeys]));
  await chrome.storage.local.set({ [CACHE_KEY]: { pubkeys, timestamp: Date.now() } });
  return pubkeys;
}

export function pickRandom<T>(list: readonly T[], count: number, random: () => number = Math.random): T[] {
  const rest = [...list];
  const out: T[] = [];
  while (rest.length > 0 && out.length < count) out.push(rest.splice(Math.floor(random() * rest.length), 1)[0]);
  return out;
}

export interface Person { pubkey: string; name: string; about: string; picture?: string }

function readProfile(pubkey: string, content: string): Person | null {
  let data: Record<string, unknown> | null;
  try { data = JSON.parse(content) as Record<string, unknown> | null; } catch { return null; }
  const text = (value: unknown) => (typeof value === 'string' ? value.trim() : '');
  const name = text(data?.display_name) || text(data?.name);
  if (!name) return null;
  const picture = text(data?.picture);
  return { pubkey, name, about: text(data?.about), picture: picture.startsWith('https://') ? picture : undefined };
}

// People with a profile, in the order asked. Those who posted lately (kind 1 among the events) go first.
export function choosePeople(
  events: { kind?: number; pubkey: string; created_at?: number; content: string }[], order: string[], count: number,
): Person[] {
  const newest = new Map<string, (typeof events)[number]>();
  const active = new Set<string>();
  for (const ev of events) {
    if (ev.kind === 1) active.add(ev.pubkey);
    if (ev.kind !== 0) continue;
    const old = newest.get(ev.pubkey);
    if (!old || (ev.created_at ?? 0) > (old.created_at ?? 0)) newest.set(ev.pubkey, ev);
  }
  const people = order.flatMap(pk => {
    const person = newest.has(pk) ? readProfile(pk, newest.get(pk)!.content) : null;
    return person ? [person] : [];
  });
  return [...people.filter(p => active.has(p.pubkey)), ...people.filter(p => !active.has(p.pubkey))].slice(0, count);
}
