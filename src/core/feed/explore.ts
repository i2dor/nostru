import { safeUrl } from '../events/media';
import { cleanPubkeys } from './wot';

type Event = { id: string; kind?: number; pubkey: string; created_at?: number; content: string; tags: string[][] };

const first = (event: Pick<Event, 'tags'>, name: string) => (event.tags.find(t => t[0] === name)?.[1] ?? '').trim();
export const addressOfEvent = (event: Event) => `${event.kind}:${event.pubkey}:${first(event, 'd')}`;
const httpsOnly = (url: string) => safeUrl(url) ?? undefined;

// Articles, packs and services can be published again under the same address. Only the newest version counts.
export function newestVersions<T extends Event>(events: T[]): T[] {
  const newest = new Map<string, T>();
  for (const event of events) {
    const key = addressOfEvent(event);
    const old = newest.get(key);
    if (!old || (event.created_at ?? 0) > (old.created_at ?? 0)) newest.set(key, event);
  }
  return Array.from(newest.values());
}

// When an article came out. Corrections keep the first date, and a date in the future does not lift it to the top.
export function articleDate(event: Event): number {
  const written = event.created_at ?? 0;
  const published = Number(first(event, 'published_at'));
  return published > 0 ? Math.min(published, written) : written;
}

// --- follow packs (NIP-51, kind 39089) ---

export const PACK_KIND = 39089;
const MIN_PEOPLE = 3;
const MAX_PEOPLE = 300;

export interface Pack { address: string; maker: string; title: string; about: string; picture?: string; people: string[]; madeAt: number }

export function readPack(event: Event): Pack | null {
  if (event.kind !== PACK_KIND) return null;
  const title = first(event, 'title') || first(event, 'name');
  const people = cleanPubkeys(event.tags.filter(t => t[0] === 'p').map(t => t[1])).slice(0, MAX_PEOPLE);
  if (!title || people.length < MIN_PEOPLE) return null;
  return {
    address: addressOfEvent(event), maker: event.pubkey, title, people,
    about: first(event, 'description'), picture: httpsOnly(first(event, 'image')), madeAt: event.created_at ?? 0,
  };
}

// Packs of people close to me first, in the order of the network, then the newest of the others
export function sortPacks(packs: Pack[], network: string[]): { close: Pack[]; others: Pack[] } {
  const place = new Map(network.map((pk, i) => [pk, i]));
  const close = packs.filter(p => place.has(p.maker)).sort((a, b) => place.get(a.maker)! - place.get(b.maker)! || b.madeAt - a.madeAt);
  const others = packs.filter(p => !place.has(p.maker)).sort((a, b) => b.madeAt - a.madeAt);
  return { close, others };
}

// --- feeds made by services (NIP-90, job 5300, announced as in NIP-89) ---

export const SERVICE_KIND = 31990;
export const FEED_JOB = 5300;
const SERVICE_MAX_AGE = 90 * 24 * 3600; // a service that runs announces itself again from time to time

export interface FeedService { address: string; pubkey: string; name: string; about: string; picture?: string; personal: boolean }

export function readFeedService(event: Event, now = Math.floor(Date.now() / 1000)): FeedService | null {
  if (event.kind !== SERVICE_KIND || !event.tags.some(t => t[0] === 'k' && t[1] === String(FEED_JOB))) return null;
  if ((event.created_at ?? 0) < now - SERVICE_MAX_AGE) return null;
  let data: Record<string, unknown> | null;
  try { data = JSON.parse(event.content) as Record<string, unknown> | null; } catch { return null; }
  const text = (value: unknown) => (typeof value === 'string' ? value.trim() : '');
  const name = text(data?.name) || text(data?.display_name);
  if (!name || Number(data?.amount) > 0) return null; // Nostru does not pay for feeds
  return {
    address: addressOfEvent(event), pubkey: event.pubkey, name, about: text(data?.about),
    picture: httpsOnly(text(data?.picture) || text(data?.image)), personal: data?.personalized === true,
  };
}

const MAX_ITEMS = 100;
export interface FeedItems { ids: string[]; addresses: { kind: number; pubkey: string; d: string }[] }

// The answer is a list of tags in JSON, in the order the service wants
export function readFeedAnswer(content: string): FeedItems {
  const items: FeedItems = { ids: [], addresses: [] };
  let list: unknown;
  try { list = JSON.parse(content); } catch {
    try { list = JSON.parse(`[${content}]`); } catch { return items; } // some services leave the outer brackets out
  }
  if (!Array.isArray(list)) return items;
  for (const tag of list.slice(0, MAX_ITEMS) as unknown[]) {
    const [name, value] = Array.isArray(tag) ? tag as unknown[] : [];
    if (typeof value !== 'string') continue;
    if (name === 'e' && /^[0-9a-f]{64}$/.test(value)) items.ids.push(value);
    const [, kind, pubkey, d] = (name === 'a' && /^(\d{1,5}):([0-9a-f]{64}):(.*)$/s.exec(value)) || [];
    if (kind) items.addresses.push({ kind: Number(kind), pubkey, d });
  }
  return items;
}

// --- what the people close to me liked, counted here ---

const MAX_POPULAR = 40;
const ENOUGH = 10;

// Likes and reposts by post, one per person. Posts that only one person liked fill the list when there are few others.
export function rankLiked(events: Event[]): { id: string; people: number }[] {
  const byPost = new Map<string, Set<string>>();
  for (const event of events) {
    if (event.kind === 7 && event.content.trim() === '-') continue; // a dislike
    const targets = event.tags.filter(t => t[0] === 'e' && /^[0-9a-f]{64}$/.test(t[1] ?? ''));
    const id = (event.kind === 7 ? targets[targets.length - 1] : targets[0])?.[1];
    if (!id) continue;
    if (!byPost.has(id)) byPost.set(id, new Set());
    byPost.get(id)!.add(event.pubkey);
  }
  const all = Array.from(byPost, ([id, people]) => ({ id, people: people.size })).sort((a, b) => b.people - a.people);
  const several = all.filter(p => p.people > 1);
  return (several.length >= ENOUGH ? several : all).slice(0, MAX_POPULAR);
}
