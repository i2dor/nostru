import { plain } from './notes';
import { previewOf } from './shared';
import type { Conversation, TalkMessage } from './types';

// Looking through the conversations that are open on this computer. Nobody else learns what is looked for.

export type RoomSort = 'new' | 'old' | 'unread' | 'name';
export interface FoundRoom { room: Conversation; message?: TalkMessage } // message: the newest one with these words

// The name of a conversation is found first, then what was written in it. nameOf: of a whole conversation, with all that it is known by
export function findRooms(rooms: Conversation[], text: string, namesOf: (room: Conversation) => string): FoundRoom[] {
  const words = plain(text).split(/\s+/).filter(Boolean);
  if (!words.length) return [];
  const fits = (where: string) => { const all = plain(where); return words.every(word => all.includes(word)); };
  const named = rooms.filter(room => fits(namesOf(room)));
  const written = rooms.filter(room => !named.includes(room)).flatMap((room): FoundRoom[] => {
    const message = room.messages.findLast(m => fits(`${m.content} ${m.file?.name ?? ''}`));
    return message ? [{ room, message }] : [];
  });
  return [...named.map(room => ({ room })), ...written];
}

const BEFORE = 24; // letters that stand before the first word that was found

// One line that shows where the words are
export function snippetOf(message: TalkMessage, text: string): string {
  const line = previewOf(message).replace(/\s+/g, ' ');
  const word = plain(text).split(/\s+/).find(Boolean) ?? '';
  const letters = [...line];
  // Letter by letter, since taking the accents off can change the length
  let at = -1;
  for (let i = 0; i < letters.length && at < 0; i++) if (plain(letters.slice(i, i + word.length + 4).join('')).startsWith(word)) at = i;
  return at > BEFORE ? `...${letters.slice(at - BEFORE).join('')}` : line;
}

// rooms: the newest first
export function inOrder(rooms: Conversation[], sort: RoomSort, unreadOf: (room: Conversation) => number, nameOf: (room: Conversation) => string): Conversation[] {
  if (sort === 'old') return [...rooms].reverse();
  if (sort === 'unread') return [...rooms].sort((a, b) => Number(unreadOf(b) > 0) - Number(unreadOf(a) > 0));
  if (sort === 'name') {
    // Those without a name, where only the key is known, go to the end
    const names = new Map(rooms.map(room => [room, nameOf(room)]));
    const nameless = (name: string) => Number(name.startsWith('npub1'));
    return [...rooms].sort((a, b) => nameless(names.get(a)!) - nameless(names.get(b)!) || names.get(a)!.localeCompare(names.get(b)!, undefined, { sensitivity: 'base' }));
  }
  return rooms;
}
