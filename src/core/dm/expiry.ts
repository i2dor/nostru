import type { Conversation } from './types';

// Messages that go away after a time (NIP-40, as NIP-17 uses it). Relays that follow the rule delete them then, and
// Nostru does not show them any more.
const HOUR = 60 * 60;
export const LASTS = [
  [0, 'Your messages stay'],
  [HOUR, 'They disappear after 1 hour'],
  [24 * HOUR, 'They disappear after 1 day'],
  [7 * 24 * HOUR, 'They disappear after 1 week'],
  [30 * 24 * HOUR, 'They disappear after 30 days'],
] as const;

const TAG = 'expiration';
const seconds = () => Math.floor(Date.now() / 1000);

export const expiryTags = (at: number | undefined): string[][] => (at ? [[TAG, String(at)]] : []);

// The message, and each of its envelopes, can name a time. The first one counts.
export function expiryIn(...layers: string[][][]): number | undefined {
  const times = layers.flatMap(tags => tags.find(t => t[0] === TAG && /^\d{1,12}$/.test(t[1] ?? ''))?.[1] ?? []).map(Number);
  return times.length ? Math.min(...times) : undefined;
}

// What an envelope says on its outside. The exact time would tell when the message was written, so it is somewhat later,
// and another one on each envelope.
export const outsideTags = (at: number | undefined, now = seconds()): string[][] =>
  expiryTags(at && at + Math.floor(Math.random() * 0.1 * Math.max(0, at - now)));

export const isOver = (at: number | undefined, now = seconds()): boolean => at !== undefined && at <= now;

// When the next one goes away, or null
export function nextOver(messages: { expires?: number }[], now = seconds()): number | null {
  const next = messages.reduce((first, { expires }) => (expires && expires > now ? Math.min(first, expires) : first), Infinity);
  return next === Infinity ? null : next;
}

// Without some of the messages, and without the conversations that had no others
export function roomsWithout(rooms: Conversation[], hidden: (message: Conversation['messages'][number]) => boolean): Conversation[] {
  let changed = false;
  const left = rooms.flatMap(room => {
    const messages = room.messages.filter(m => !hidden(m));
    if (messages.length === room.messages.length) return room;
    changed = true;
    return messages.length ? { ...room, messages, lastMessage: messages.at(-1) ?? null } : [];
  });
  return changed ? left.sort((a, b) => (b.lastMessage?.timestamp ?? 0) - (a.lastMessage?.timestamp ?? 0)) : rooms;
}
