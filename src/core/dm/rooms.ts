import type { Conversation, TalkMessage } from './types';

export const MAX_GROUP = 10; // besides the user; every message goes out once for each person, so NIP-17 advises no more

// A conversation is known by the people in it. For two people that is the other one's key.
export const roomId = (people: string[]) => [...new Set(people)].sort().join();
export const peopleOf = (id: string) => id.split(',');

export function roomsOf(messages: TalkMessage[]): Conversation[] {
  const rooms = new Map<string, TalkMessage[]>();
  for (const message of messages) {
    const id = roomId(message.people);
    rooms.set(id, [...rooms.get(id) ?? [], message]);
  }
  return [...rooms].map(([id, found]) => {
    const sorted = found.sort((a, b) => a.timestamp - b.timestamp);
    return { id, people: peopleOf(id), subject: sorted.findLast(m => m.subject)?.subject ?? '', messages: sorted, lastMessage: sorted.at(-1) ?? null };
  }).sort((a, b) => (b.lastMessage?.timestamp ?? 0) - (a.lastMessage?.timestamp ?? 0));
}

// In a group only the messages of a blocked person go away
export function withoutBlocked(rooms: Conversation[], blocked: ReadonlySet<string>): Conversation[] {
  return rooms.flatMap(room => {
    if (!room.people.some(p => blocked.has(p))) return room;
    const messages = room.people.length > 1 ? room.messages.filter(m => !blocked.has(m.from)) : [];
    return messages.length ? { ...room, messages, lastMessage: messages.at(-1) ?? null } : [];
  });
}
