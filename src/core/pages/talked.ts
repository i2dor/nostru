import type { NostrEvent } from 'nostr-tools';
import { COMMENT_KIND } from '../events/nip22';
import { pageKey } from './address';
import { pageOf } from './comments';

export interface TalkedPage {
  key: string;
  address: string;
  count: number;      // comments and highlights
  others: number;     // those that the user did not write
  last: NostrEvent;   // the newest one
  wrote: boolean;     // the user said something there
  fresh: number;      // what others said there after the user
}

type Said = Map<string, { address: string; events: NostrEvent[]; mine: number | null }>; // mine: when the user last wrote there

function byPage(events: NostrEvent[], me: string): Said {
  const pages: Said = new Map();
  for (const event of events) {
    const address = pageOf(event);
    const key = pageKey(address ?? undefined);
    if (!address || !key) continue;
    const page = pages.get(key) ?? { address, events: [], mine: null };
    page.events.push(event);
    if (event.pubkey === me) page.mine = Math.max(page.mine ?? 0, event.created_at);
    pages.set(key, page);
  }
  return pages;
}

// The web pages that people talk about, those with the newest words first. counts: whose words count
export function talkedPages(events: NostrEvent[], me: string, counts: (pubkey: string) => boolean): TalkedPage[] {
  return [...byPage(events.filter(event => event.pubkey === me || counts(event.pubkey)), me)].map(([key, { address, events: said, mine }]) => ({
    key,
    address,
    count: said.length,
    others: said.filter(event => event.pubkey !== me).length,
    last: said.reduce((a, b) => (b.created_at > a.created_at ? b : a)),
    wrote: mine !== null,
    fresh: mine === null ? 0 : said.filter(event => event.pubkey !== me && event.created_at > mine).length,
  })).sort((a, b) => b.last.created_at - a.last.created_at);
}

// What others wrote on a page after the user did. Answers to the user name the user, and come as such already.
export function newsOnPages(events: NostrEvent[], me: string, hidden: (pubkey: string) => boolean): NostrEvent[] {
  return [...byPage(events, me).values()].flatMap(({ events: said, mine }) => {
    if (mine === null) return [];
    const first = Math.min(...said.filter(event => event.pubkey === me).map(event => event.created_at));
    return said.filter(event => event.kind === COMMENT_KIND && event.pubkey !== me && !hidden(event.pubkey) && event.created_at > first
      && !event.tags.some(t => t[0]?.toLowerCase() === 'p' && t[1] === me));
  }).sort((a, b) => b.created_at - a.created_at);
}
