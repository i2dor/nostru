import { schnorr } from '@noble/curves/secp256k1.js';
import { sha256 } from '@noble/hashes/sha2.js';
import { hexToBytes } from '@noble/hashes/utils.js';
import { nip19, type NostrEvent } from 'nostr-tools';
import { safeRelay } from '../relays/safe';
import { addressOf } from './deletion';
import type { Post } from './publish';

// Lives (NIP-53): an event that changes while the live goes on, and a chat that names its address
export const LIVE_KIND: number = 30311;
export const LIVE_CHAT_KIND: number = 1311;
export const LONGEST_MESSAGE = 500;
const SILENT = 3600;          // seconds; whoever is live changes the event more often than that
const LATE = 24 * 3600;       // an announced live that did not start
const MAX_RELAYS = 6;

type LiveEvent = { id: string; pubkey: string; kind?: number; created_at?: number; tags: string[][] };

export interface Live {
  address: string;
  by: string;             // who signed the event, often the service that carries the live
  host: string;
  agreed: boolean;        // the host signed it, or signed that they take part
  title: string;
  summary: string;
  picture?: string;
  stream?: string;
  direct?: string;        // no server: the key under which the host answers whoever wants to watch
  asks?: boolean;         // people that the host does not follow can ask them to come in
  recording?: string;
  status: 'live' | 'planned' | 'ended';
  starts?: number;
  viewers?: number;
  relays: string[];
}

function httpsOnly(url: string): string | undefined {
  try {
    return new URL(url).protocol === 'https:' ? url : undefined;
  } catch {
    return undefined;
  }
}

function agrees(address: string, pubkey: string, proof: string | undefined): boolean {
  if (!proof || !/^[0-9a-f]{128}$/i.test(proof)) return false;
  try {
    return schnorr.verify(hexToBytes(proof), sha256(new TextEncoder().encode(address)), hexToBytes(pubkey));
  } catch {
    return false;
  }
}

export function readLive(event: LiveEvent, now = Math.floor(Date.now() / 1000)): Live | null {
  const address = event.kind === LIVE_KIND ? addressOf(event) : null;
  if (!address) return null;
  const first = (name: string) => (event.tags.find(t => t[0] === name)?.[1] ?? '').trim();
  const number = (name: string) => { const n = Number(first(name)); return first(name) && Number.isFinite(n) && n >= 0 ? Math.floor(n) : undefined; };
  const people = event.tags.filter(t => t[0] === 'p' && /^[0-9a-f]{64}$/.test(t[1] ?? ''));
  const named = people.find(t => t[3]?.toLowerCase() === 'host');
  const host = named?.[1] ?? event.pubkey;
  const starts = number('starts');
  const [, room = '', door] = event.tags.find(t => t[0] === 'webrtc') ?? [];
  const said = first('status').toLowerCase();
  const status = said === 'live' ? ((event.created_at ?? 0) < now - SILENT ? 'ended' : 'live')
    : said === 'planned' && (starts === undefined || starts > now - LATE) ? 'planned'
    : 'ended';
  return {
    address,
    by: event.pubkey,
    host,
    agreed: host === event.pubkey || agrees(address, host, named?.[4]),
    title: first('title').slice(0, 200) || 'Live',
    summary: first('summary').slice(0, 2000),
    picture: httpsOnly(first('image')),
    stream: httpsOnly(first('streaming')),
    direct: host === event.pubkey && /^[0-9a-f]{64}$/.test(room) ? room : undefined,
    asks: door === 'ask' || undefined,
    recording: httpsOnly(first('recording')),
    status,
    starts,
    viewers: number('current_participants'),
    relays: Array.from(new Set((event.tags.find(t => t[0] === 'relays')?.slice(1) ?? []).map(safeRelay).filter(url => url !== null))).slice(0, MAX_RELAYS),
  };
}

export interface FoundLive<T> { event: T; live: Live }

// The newest version of each, those that are on now or announced
export function openLives<T extends LiveEvent>(events: T[], now = Math.floor(Date.now() / 1000)): FoundLive<T>[] {
  const newest = new Map<string, T>();
  for (const event of events) {
    const address = event.kind === LIVE_KIND ? addressOf(event) : null;
    if (address && (event.created_at ?? 0) > (newest.get(address)?.created_at ?? -1)) newest.set(address, event);
  }
  return Array.from(newest.values()).flatMap(event => {
    const live = readLive(event, now);
    return live && live.status !== 'ended' && (live.status === 'planned' || live.stream || live.direct) ? [{ event, live }] : [];
  });
}

// On now before announced. On now: the most watched first. Announced: the next first.
export function sortLives<T>(lives: FoundLive<T>[]): FoundLive<T>[] {
  const rank = (l: Live) => (l.status === 'live' ? 0 : 1);
  return [...lives].sort(({ live: a }, { live: b }) => rank(a) - rank(b)
    || (a.status === 'live' ? (b.viewers ?? 0) - (a.viewers ?? 0) : (a.starts ?? Infinity) - (b.starts ?? Infinity)) || 0);
}

// Every word has to be somewhere: in the title, what it is about, its hashtags, or the name of the host where it is known
export function matchesLive(asked: string, live: Live, tags: string[][], name = ''): boolean {
  const plain = (text: string) => text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
  const all = plain([live.title, live.summary, name, ...tags.filter(t => t[0] === 't').map(t => `#${t[1] ?? ''}`)].join(' '));
  return plain(asked).split(/\s+/).filter(Boolean).every(word => all.includes(word));
}

export interface OwnLive { id: string; title: string; room: string; starts: number; relays: string[]; host: string; ask?: boolean }

// The user's own live, straight from their computer. Other apps show its title and who it is for.
export const FOR_WHOM = 'For the people I follow, in Nostru.';
export const FOR_OTHERS = 'For the people I follow, in Nostru. Others can ask to come in.';

// In a post of the host, whatever else they write there
export const liveNow = (title: string) => `🔴 ${title.endsWith(' is live') ? title : `Live now: ${title}`}`;

// At the end of a post about such a live, for those who read it elsewhere. Nostru does not show it.
export const GET_NOSTRU = 'To watch it, get Nostru, a free extension for Chrome: https://github.com/i2dor/nostru#install';
export const withoutInvitation = (content: string) => (content.trimEnd().endsWith(GET_NOSTRU) ? content.trimEnd().slice(0, -GET_NOSTRU.length).trimEnd() : content);

export function ownLive({ id, title, room, starts, relays, host, ask }: OwnLive, status: 'live' | 'ended', now = Math.floor(Date.now() / 1000)): Post {
  return {
    kind: LIVE_KIND,
    content: '',
    tags: [
      ['d', id],
      ['title', title],
      ['summary', ask ? FOR_OTHERS : FOR_WHOM],
      ['status', status],
      ['starts', String(starts)],
      ...(status === 'ended' ? [['ends', String(now)]] : [['webrtc', room, ...(ask ? ['ask'] : [])]]),
      ['p', host, '', 'Host'],
      ['relays', ...relays],
    ],
  };
}

export function chatMessage(live: Live, content: string, answered?: { id: string; pubkey: string }): Post {
  return {
    kind: LIVE_CHAT_KIND,
    content,
    tags: [
      ['a', live.address, live.relays[0] ?? '', 'root'],
      ...(answered ? [['e', answered.id, '', 'reply'], ['p', answered.pubkey]] : []),
    ],
  };
}

export const answeredIn = (message: { tags: string[][] }) => message.tags.find(t => t[0] === 'e' && t[3] !== 'mention')?.[1];

// The request inside a zap, when whoever it names really signed it, for this live or one of these posts about it. Anyone can write a receipt.
export function zapRequestFor(receipt: { tags: string[][] }, address: string, isSigned: (event: NostrEvent) => boolean, posts: string[] = []): NostrEvent | null {
  try {
    const request = JSON.parse(receipt.tags.find(t => t[0] === 'description')?.[1] ?? '') as NostrEvent;
    return request.kind === 9734 && request.tags.some(t => (t[0] === 'a' && t[1] === address) || (t[0] === 'e' && posts.includes(t[1]))) && isSigned(request) ? request : null;
  } catch {
    return null;
  }
}

// A page that shows the live where Nostru cannot
export function liveLink(live: Live): string {
  const [kind, pubkey, ...rest] = live.address.split(':');
  try {
    return `https://zap.stream/${nip19.naddrEncode({ kind: Number(kind), pubkey, identifier: rest.join(':'), relays: live.relays.slice(0, 2) })}`;
  } catch {
    return 'https://zap.stream'; // a name or a relay that is too long for an address
  }
}
