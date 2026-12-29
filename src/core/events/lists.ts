import { NDKEvent } from '@nostr-dev-kit/ndk';
import type NDK from '@nostr-dev-kit/ndk';
import type { RelayConfig } from '../store/relays';
import { fetchLatestEvent, recordPublished } from './fetch';

export class ListNotFoundError extends Error {
  constructor(
    public readonly kind: number,
    public readonly responded: number,
    public readonly total: number,
  ) {
    super(`No existing list of kind ${kind} found on relays (${responded}/${total})`);
    this.name = 'ListNotFoundError';
  }
}

export class UncertainRelaysError extends Error {
  constructor(
    public readonly responded: number,
    public readonly total: number,
  ) {
    super(`Relay state uncertain (${responded}/${total} responded)`);
    this.name = 'UncertainRelaysError';
  }
}

// Per-kind serial queue: prevents two operations on the same kind from racing.
const serials = new Map<number, Promise<void>>();

function serial(kind: number, fn: () => Promise<void>): Promise<void> {
  const prev = serials.get(kind) ?? Promise.resolve();
  const next = prev.then(fn);
  serials.set(kind, next.catch(() => {}));
  return next;
}

function nextTs(oldTs: number | undefined): number {
  return Math.max(Math.floor(Date.now() / 1000), (oldTs ?? 0) + 1);
}

async function myPubkey(ndk: NDK): Promise<string> {
  return (await ndk.signer!.user()).pubkey;
}

function normalizeRelayUrl(url: string): string {
  try {
    return new URL(url).href.replace(/\/$/, '');
  } catch {
    return url.replace(/\/$/, '');
  }
}

// Deep-equal check for tag arrays to avoid no-op publishes
function tagsEqual(a: string[][], b: string[][]): boolean {
  if (a.length !== b.length) return false;
  return a.every((tag, i) => {
    const other = b[i];
    return tag.length === other.length && tag.every((v, j) => v === other[j]);
  });
}

interface UpdateOptions { force?: boolean }

// NIP-51 list helpers (kind 10000, 10001, 10003)
async function updateNip51(
  ndk: NDK,
  kind: number,
  tagName: string,
  op: 'add' | 'remove',
  item: string,
  options?: UpdateOptions,
): Promise<void> {
  return serial(kind, async () => {
    const pubkey = await myPubkey(ndk);
    const result = await fetchLatestEvent(ndk, { kinds: [kind], authors: [pubkey] });

    if (result.status === 'uncertain') throw new UncertainRelaysError(result.responded, result.total);
    if (result.status === 'not_found') {
      if (op === 'remove') return; // nothing to remove from a non-existent list
      if (!options?.force) throw new ListNotFoundError(kind, result.responded, result.total);
    }

    const existing = result.status === 'found' ? result.event : null;
    const tags = existing?.tags ?? [];
    const content = existing?.content ?? '';
    const oldTs = existing?.created_at;

    let newTags: string[][];
    if (op === 'add') {
      const already = tags.some(t => t[0] === tagName && t[1] === item);
      newTags = already ? tags : [...tags, [tagName, item]];
    } else {
      newTags = tags.filter(t => !(t[0] === tagName && t[1] === item));
    }

    if (tagsEqual(newTags, tags)) return; // nothing changed

    const ev = new NDKEvent(ndk, {
      kind,
      content,
      tags: newTags,
      created_at: nextTs(oldTs),
    });
    await ev.sign();
    await ev.publish();
    recordPublished(pubkey, kind, ev);
  });
}

export async function publishMuteList(
  ndk: NDK,
  op: 'add' | 'remove',
  pubkey: string,
  options?: UpdateOptions,
): Promise<void> {
  return updateNip51(ndk, 10000, 'p', op, pubkey, options);
}

export async function publishPinList(
  ndk: NDK,
  op: 'add' | 'remove',
  eventId: string,
  options?: UpdateOptions,
): Promise<void> {
  return updateNip51(ndk, 10001, 'e', op, eventId, options);
}

export async function publishBookmarkList(
  ndk: NDK,
  op: 'add' | 'remove',
  eventId: string,
  options?: UpdateOptions,
): Promise<void> {
  return updateNip51(ndk, 10003, 'e', op, eventId, options);
}

export async function fetchNip51List(
  ndk: NDK,
  pubkey: string,
  kind: number,
): Promise<string[]> {
  const result = await fetchLatestEvent(ndk, { kinds: [kind], authors: [pubkey] });
  if (result.status !== 'found') return [];
  const tag = kind === 10000 ? 'p' : 'e';
  return result.event.tags.filter(t => t[0] === tag && t[1]).map(t => t[1]);
}

// NIP-65 relay list (kind 10002)
export async function publishRelayList(
  ndk: NDK,
  op: 'add' | 'remove' | 'update',
  relay: RelayConfig,
  options?: UpdateOptions,
): Promise<void> {
  return serial(10002, async () => {
    const pubkey = await myPubkey(ndk);
    const result = await fetchLatestEvent(ndk, { kinds: [10002], authors: [pubkey] });

    if (result.status === 'uncertain') throw new UncertainRelaysError(result.responded, result.total);
    if (result.status === 'not_found' && !options?.force) throw new ListNotFoundError(10002, result.responded, result.total);

    const existing = result.status === 'found' ? result.event : null;
    const tags = existing?.tags ?? [];
    const content = existing?.content ?? '';
    const oldTs = existing?.created_at;

    const normUrl = normalizeRelayUrl(relay.url);

    let newTags: string[][];
    if (op === 'remove') {
      newTags = tags.filter(t => !(t[0] === 'r' && normalizeRelayUrl(t[1]) === normUrl));
    } else {
      const marker = relay.read && relay.write ? undefined
        : relay.read ? 'read' : 'write';
      const newTag = marker ? ['r', relay.url, marker] : ['r', relay.url];
      const existingIdx = tags.findIndex(t => t[0] === 'r' && normalizeRelayUrl(t[1]) === normUrl);
      if (existingIdx >= 0) {
        newTags = tags.map((t, i) => i === existingIdx ? newTag : t);
      } else {
        newTags = [...tags, newTag];
      }
    }

    if (tagsEqual(newTags, tags)) return; // nothing changed

    const ev = new NDKEvent(ndk, {
      kind: 10002,
      content,
      tags: newTags,
      created_at: nextTs(oldTs),
    });
    await ev.sign();
    await ev.publish();
    recordPublished(pubkey, 10002, ev);
  });
}

// Reset relay list to a full replacement (only used for "Reset to defaults")
export async function resetRelayList(ndk: NDK, relays: RelayConfig[]): Promise<void> {
  return serial(10002, async () => {
    const pubkey = await myPubkey(ndk);
    const result = await fetchLatestEvent(ndk, { kinds: [10002], authors: [pubkey] });
    const oldTs = result.status === 'found' ? result.event.created_at : undefined;
    const content = result.status === 'found' ? result.event.content : '';

    const tags = relays.map(({ url, read, write }) => {
      if (read && write) return ['r', url];
      if (read) return ['r', url, 'read'];
      return ['r', url, 'write'];
    });
    const ev = new NDKEvent(ndk, {
      kind: 10002,
      content,
      tags,
      created_at: nextTs(oldTs),
    });
    await ev.sign();
    await ev.publish();
    recordPublished(pubkey, 10002, ev);
  });
}

// Relays for private messages (NIP-17, kind 10050)
export const publishMessageRelays = (ndk: NDK, relays: string[]) => publishAddresses(ndk, 10050, 'relay', relays);

// Servers for pictures (Blossom, BUD-03)
export const publishMediaServers = (ndk: NDK, servers: string[]) => publishAddresses(ndk, 10063, 'server', servers);

// Replaces the addresses and keeps anything else that is on the list
async function publishAddresses(ndk: NDK, kind: number, name: string, urls: string[]): Promise<void> {
  return serial(kind, async () => {
    const pubkey = await myPubkey(ndk);
    const result = await fetchLatestEvent(ndk, { kinds: [kind], authors: [pubkey] });
    if (result.status === 'uncertain') throw new UncertainRelaysError(result.responded, result.total);
    const existing = result.status === 'found' ? result.event : null;
    const ev = new NDKEvent(ndk, {
      kind,
      content: existing?.content ?? '',
      tags: [...urls.map(url => [name, url]), ...(existing?.tags ?? []).filter(t => t[0] !== name)],
      created_at: nextTs(existing?.created_at),
    });
    await ev.sign();
    await ev.publish();
    recordPublished(pubkey, kind, ev);
  });
}
