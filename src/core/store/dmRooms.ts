import { alone } from './alone';
import { shortId } from './dmPeople';
import { readSealed, writeSealed } from './sealedStore';
import { isAhead } from '../time';
import { roomsWithout } from '../dm/expiry';
import type { RoomSort } from '../dm/find';
import type { Conversation } from '../dm/types';

// What the user did with their conversations: read up to where, put away, deleted, and how long it stays. It stays on this computer, encrypted
// like the list of whose messages are welcome (see dmPeople.ts).
export const dmRoomsKey = (pubkey: string) => `nostru:dmRooms:${pubkey}`;
export const DM_ROOMS_LABEL = 'nostru:dm-rooms-v1';
const MAX_ROOMS = 5000;
const MAX_GONE = 20_000;
const SHORT = 16; // hex digits tell messages apart

export interface DmRooms {
  since: number;                    // what came before this counts as read: nobody kept count then
  read: Record<string, number>;     // the time of the last message that was seen
  archived: Record<string, number>; // the time of the last message when it was put away
  lasts: Record<string, number>;    // after how many seconds the user's messages disappear
  gone: string[];                   // messages that were deleted here. A relay may still give them back.
  sort: RoomSort;
}

type Room = Pick<Conversation, 'ids' | 'messages' | 'lastMessage'>;

export async function getDmRooms(pubkey: string, secretHex: string, now = Math.floor(Date.now() / 1000)): Promise<DmRooms> {
  const plain = await readSealed(dmRoomsKey(pubkey), secretHex, DM_ROOMS_LABEL);
  return { since: now, read: {}, archived: {}, lasts: {}, gone: [], sort: 'new', ...(plain ? JSON.parse(plain) as Partial<DmRooms> : {}) };
}

const change = changeDmRooms;
export function changeDmRooms(pubkey: string, secretHex: string, how: (before: DmRooms) => DmRooms): Promise<void> {
  return alone('nostru:dmRooms', async () => {
    const before = await getDmRooms(pubkey, secretHex);
    const after = how(before);
    if (after !== before) await writeSealed(pubkey, dmRoomsKey(pubkey), secretHex, DM_ROOMS_LABEL, JSON.stringify(after));
  });
}

const latest = (marks: Record<string, number>, ids: string[]) => Math.max(0, ...ids.map(id => marks[shortId(id)] ?? 0));
// The newest mark at the end, so that the oldest ones go first when there are too many
function mark(marks: Record<string, number>, ids: string[], at: number | null): Record<string, number> {
  const keys = new Set(ids.map(shortId));
  const others = Object.entries(marks).filter(([id]) => !keys.has(id));
  return Object.fromEntries([...others, ...(at === null ? [] : [...keys].map(id => [id, at] as const))].slice(-MAX_ROOMS));
}

// Written down once, so that it does not move
export const beginCounting = (pubkey: string, secretHex: string) => alone('nostru:dmRooms', async () => {
  if (await readSealed(dmRoomsKey(pubkey), secretHex, DM_ROOMS_LABEL) !== null) return;
  await writeSealed(pubkey, dmRoomsKey(pubkey), secretHex, DM_ROOMS_LABEL, JSON.stringify(await getDmRooms(pubkey, secretHex)));
});

export const readRoom = (pubkey: string, secretHex: string, ids: string[], at: number) =>
  change(pubkey, secretHex, before => (at <= Math.max(before.since, latest(before.read, ids)) ? before : { ...before, read: mark(before.read, ids, at) }));

// When something was last written. A date that is still to come does not count: nothing would be newer than that.
export const lastIn = ({ messages }: Pick<Room, 'messages'>): number =>
  messages.reduce((last, { timestamp }) => (timestamp > last && !isAhead(timestamp) ? timestamp : last), 0);

export const archiveRoom = (pubkey: string, secretHex: string, { ids, messages }: Room, on: boolean) =>
  change(pubkey, secretHex, before => ({ ...before, archived: mark(before.archived, ids, on ? Math.max(1, lastIn({ messages })) : null) }));

export const forgetMessages = (pubkey: string, secretHex: string, messages: string[]) =>
  change(pubkey, secretHex, before => ({ ...before, gone: [...new Set([...before.gone, ...messages.map(id => id.slice(0, SHORT))])].slice(-MAX_GONE) }));

export const sortRooms = (pubkey: string, secretHex: string, sort: RoomSort) =>
  change(pubkey, secretHex, before => (before.sort === sort ? before : { ...before, sort }));

export function unreadIn({ since, read }: DmRooms, { ids, messages }: Room, me: string): number {
  const seen = Math.max(since, latest(read, ids));
  return messages.filter(m => m.from !== me && m.timestamp > seen && !isAhead(m.timestamp)).length;
}

// Something new brings it back
export function isArchived({ archived }: DmRooms, { ids, messages }: Room): boolean {
  const at = latest(archived, ids);
  return at > 0 && lastIn({ messages }) <= at;
}

// How long the user's messages stay in a conversation, in seconds. 0: for good.
export const lastsIn = ({ lasts }: DmRooms, ids: string[]) => latest(lasts, ids);
export const setLasts = (pubkey: string, secretHex: string, ids: string[], lasts: number) =>
  change(pubkey, secretHex, before => ({ ...before, lasts: mark(before.lasts, ids, lasts || null) }));

// Without the messages that were deleted
export const withoutGone = (rooms: Conversation[], gone: ReadonlySet<string>): Conversation[] =>
  (gone.size ? roomsWithout(rooms, m => gone.has(m.id.slice(0, SHORT))) : rooms);
