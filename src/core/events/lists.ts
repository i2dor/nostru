import { NDKEvent } from '@nostr-dev-kit/ndk';
import type NDK from '@nostr-dev-kit/ndk';
import type { RelayConfig } from '../store/relays';
import { getSeenList, takeOwnList, type OwnList, type SeenList } from '../store/ownLists';
import { fetchLatestEvent, recordPublished } from './fetch';
import { readPrivateItems, sealPrivateItems } from './privateItems';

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

// A list of the user as it is on the relays. Without one, a change starts a new list only when the user said so.
async function myList(ndk: NDK, pubkey: string, kind: number, force?: boolean): Promise<NDKEvent | null> {
  const result = await fetchLatestEvent(ndk, { kinds: [kind], authors: [pubkey] });
  if (result.status === 'uncertain') throw new UncertainRelaysError(result.responded, result.total);
  if (result.status === 'found') return result.event;
  if (!force) throw new ListNotFoundError(kind, result.responded, result.total);
  return null;
}

async function publishList(ndk: NDK, pubkey: string, kind: number, tags: string[][], content: string, old: NDKEvent | null): Promise<NDKEvent> {
  const event = new NDKEvent(ndk, { kind, content, tags, created_at: nextTs(old?.created_at) });
  await event.sign();
  await event.publish();
  recordPublished(pubkey, kind, event);
  return event;
}

const isItem = (name: string, item: string) => (tag: string[]) => tag[0] === name && tag[1] === item;

// The posts pinned to the profile, for everyone to see (NIP-51, kind 10001)
export async function publishPinList(ndk: NDK, op: 'add' | 'remove', eventId: string, options?: UpdateOptions): Promise<void> {
  return serial(10001, async () => {
    const pubkey = await myPubkey(ndk);
    const old = await myList(ndk, pubkey, 10001, options?.force || op === 'remove');
    const tags = old?.tags ?? [];
    const has = tags.some(isItem('e', eventId));
    if (has === (op === 'add')) return;
    const changed = op === 'add' ? [...tags, ['e', eventId]] : tags.filter(tag => !isItem('e', eventId)(tag));
    await publishList(ndk, pubkey, 10001, changed, old?.content ?? '', old);
  });
}

// The badges that the user wears, for every app that shows badges (NIP-58, kind 10008)
export async function publishWornList(ndk: NDK, change: (tags: string[][]) => string[][], options?: UpdateOptions): Promise<NDKEvent | null> {
  let made: NDKEvent | null = null;
  await serial(10008, async () => {
    const pubkey = await myPubkey(ndk);
    const old = await myList(ndk, pubkey, 10008, options?.force);
    made = await publishList(ndk, pubkey, 10008, change(old?.tags ?? []), old?.content ?? '', old);
  });
  return made;
}

// Where others can pay the user, for every app that shows it (NIP-A3, kind 10133). Kinds that Nostru does not know stay.
export async function publishPayList(ndk: NDK, op: 'add' | 'remove', type: string, address: string): Promise<void> {
  return serial(10133, async () => {
    const pubkey = await myPubkey(ndk);
    const old = await myList(ndk, pubkey, 10133, true);
    const tags = old?.tags ?? [];
    const is = (tag: string[]) => tag[0] === 'payto' && tag[1] === type && tag[2] === address;
    if (tags.some(is) === (op === 'add')) return;
    await publishList(ndk, pubkey, 10133, op === 'add' ? [...tags, ['payto', type, address]] : tags.filter(tag => !is(tag)), old?.content ?? '', old);
  });
}

// --- the lists that are nobody else's business: whom the user muted, and what they saved ---

const OWN: Record<OwnList, { kind: number; name: string; all: string[] }> = {
  mutes: { kind: 10000, name: 'p', all: ['p', 't', 'word', 'e'] },
  bookmarks: { kind: 10003, name: 'e', all: ['e', 'a', 't', 'r'] },
};

function seenOf(list: OwnList, event: Pick<NDKEvent, 'id' | 'created_at' | 'tags'>, hidden: string[][]): SeenList {
  const ids = (tags: string[][]) => tags.filter(tag => tag[0] === OWN[list].name && /^[0-9a-f]{64}$/.test(tag[1] ?? '')).map(tag => tag[1]);
  const open = new Set(ids(event.tags));
  return { id: event.id, at: event.created_at ?? 0, items: Array.from(new Set([...open, ...ids(hidden)])), open: open.size };
}

const remember = (pubkey: string, list: OwnList, event: NDKEvent, hidden: string[][]) =>
  takeOwnList(pubkey, list, seenOf(list, event, hidden)).catch(() => { /* the next look at the relays saves it */ });

// What Nostru adds, only the user can read. What another app left open stays open until the user closes it.
async function changeOwnList(ndk: NDK, list: OwnList, op: 'add' | 'remove', item: string, options?: UpdateOptions): Promise<void> {
  const { kind, name } = OWN[list];
  return serial(kind, async () => {
    const pubkey = await myPubkey(ndk);
    const old = await myList(ndk, pubkey, kind, options?.force || op === 'remove');
    if (!old && op === 'remove') return;
    const tags = old?.tags ?? [];
    const hidden = await readPrivateItems(ndk, old?.content ?? '');
    const is = isItem(name, item);
    if ((tags.some(is) || hidden.some(is)) === (op === 'add')) return;
    const nowHidden = op === 'add' ? [...hidden, [name, item]] : hidden.filter(tag => !is(tag));
    // What did not change is not encrypted again
    const content = nowHidden.length === hidden.length ? old?.content ?? '' : await sealPrivateItems(ndk, nowHidden);
    const event = await publishList(ndk, pubkey, kind, tags.filter(tag => op === 'add' || !is(tag)), content, old);
    await remember(pubkey, list, event, nowHidden);
  });
}

export const publishMuteList = (ndk: NDK, op: 'add' | 'remove', pubkey: string, options?: UpdateOptions) => changeOwnList(ndk, 'mutes', op, pubkey, options);
export const publishBookmarkList = (ndk: NDK, op: 'add' | 'remove', eventId: string, options?: UpdateOptions) => changeOwnList(ndk, 'bookmarks', op, eventId, options);

// Puts everything that is open in the list into its private part
export async function closeOwnList(ndk: NDK, list: OwnList): Promise<void> {
  const { kind, all } = OWN[list];
  return serial(kind, async () => {
    const pubkey = await myPubkey(ndk);
    const old = await myList(ndk, pubkey, kind);
    if (!old) return;
    const hidden = await readPrivateItems(ndk, old.content);
    const open = old.tags.filter(tag => all.includes(tag[0]));
    if (open.length === 0) { await remember(pubkey, list, old, hidden); return; }
    const together = [...hidden, ...open.filter(tag => !hidden.some(isItem(tag[0], tag[1])))];
    const event = await publishList(ndk, pubkey, kind, old.tags.filter(tag => !all.includes(tag[0])), await sealPrivateItems(ndk, together), old);
    await remember(pubkey, list, event, together);
  });
}

// Brings here what another app changed in the list since the last look
export async function readOwnList(ndk: NDK, list: OwnList): Promise<void> {
  const { kind } = OWN[list];
  return serial(kind, async () => {
    const pubkey = await myPubkey(ndk);
    const result = await fetchLatestEvent(ndk, { kinds: [kind], authors: [pubkey] });
    if (result.status !== 'found') return;
    const { event } = result;
    const seen = await getSeenList(pubkey, list);
    if (seen && (event.id === seen.id || (event.created_at ?? 0) <= seen.at)) return;
    await takeOwnList(pubkey, list, seenOf(list, event, await readPrivateItems(ndk, event.content)));
  });
}

export async function fetchNip51List(
  ndk: NDK,
  pubkey: string,
  kind: number,
): Promise<string[]> {
  const result = await fetchLatestEvent(ndk, { kinds: [kind], authors: [pubkey] });
  if (result.status !== 'found') return [];
  return result.event.tags.filter(t => t[0] === 'e' && t[1]).map(t => t[1]);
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
    if (op === 'remove' || (!relay.read && !relay.write)) { // without a mark other apps would read and write there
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

    const tags = relays.filter(r => r.read || r.write).map(({ url, read, write }) => {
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
