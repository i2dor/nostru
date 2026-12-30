import type NDK from '@nostr-dev-kit/ndk';
import { safeRelay } from '../dm/relays';

const MAX_OTHERS = 12; // each one is a connection more

export const plain = (url: string) => url.replace(/\/+$/, '').toLowerCase();

// Where these accounts write, as far as NDK found out while it looked for their posts
export function writesOf(ndk: NDK, pubkeys: string[]): Map<string, string[]> {
  const tracker = (ndk as NDK & {
    outboxTracker?: { data: { get(pk: string): { writeRelays?: Set<string> } | undefined } };
  }).outboxTracker;
  return new Map(pubkeys.map(pk => {
    const urls = [...(tracker?.data.get(pk)?.writeRelays ?? [])].map(safeRelay).filter(url => url !== null);
    return [pk, urls];
  }));
}

// Some accounts write to none of the user's relays. The fewest relays that have the posts of most of them, with whom to
// ask each one for.
export function otherRelays(writes: Map<string, string[]>, own: string[]): Map<string, string[]> {
  const known = new Set(own.map(plain));
  const left = new Map([...writes].filter(([, urls]) => urls.length > 0 && !urls.some(url => known.has(plain(url)))));
  const picked = new Map<string, string[]>();
  while (left.size > 0 && picked.size < MAX_OTHERS) {
    const who = new Map<string, string[]>();
    for (const [pk, urls] of left) {
      for (const url of new Set(urls.map(plain))) who.set(url, [...(who.get(url) ?? []), pk]);
    }
    const [best, authors] = [...who].reduce((a, b) => (b[1].length > a[1].length ? b : a));
    const url = left.get(authors[0])!.find(u => plain(u) === best)!;
    picked.set(url, authors);
    for (const pk of authors) left.delete(pk);
  }
  return picked;
}
