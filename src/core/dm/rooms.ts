import { printOf, type GroupSign } from './groups';
import type { Conversation, TalkMessage } from './types';

export const MAX_GROUP = 10; // besides the user; every message goes out once for each person, so NIP-17 advises no more

// A conversation is known by the people in it. For two people that is the other one's key.
// A group with a sign of its own keeps its place when people are added, see roomsOf.
export const roomId = (people: string[]) => [...new Set(people)].sort().join();
export const peopleOf = (id: string) => id.split(',');
const signId = (sign: string) => `g:${sign}`;

// What a message says about its place, for lists that only know ids
export const idsOfMessage = ({ people, group }: Pick<TalkMessage, 'people' | 'group'>): string[] =>
  [roomId(people), ...(group && people.length > 1 ? [signId(group.id)] : [])];

interface Open {
  ids: string[];
  everyone: Set<string>;  // with the user
  signs: GroupSign[];
  from: Set<string>;      // prints of the people it began with, when that is sure
  sets: Set<string>;      // who was in it at any time
  messages: TalkMessage[];
  at: number;             // when it was last used, as a count
}

// Anyone can put any sign on a message, so a sign counts only from somebody who is in the group already. Whoever is in
// it can add people, as long as there is room, but not somebody whom the user blocked. Who came in is worked out here, since
// a message can keep quiet about it. What comes without a sign, from other apps, goes to the group that has or had just
// these people.
export function roomsOf(messages: TalkMessage[], me: string, blocked: ReadonlySet<string> = new Set()): Conversation[] {
  const rooms: Open[] = [];
  const bySign = new Map<string, Open>();
  const begin = (id: string, everyone: string[], from: string[]): Open => {
    const room = { ids: [id], everyone: new Set(everyone), signs: [], from: new Set(from), sets: new Set<string>(), messages: [], at: 0 };
    rooms.push(room);
    return room;
  };
  const latest = (fits: (room: Open) => boolean) => rooms.reduce<Open | undefined>((best, room) => (fits(room) && (!best || room.at > best.at) ? room : best), undefined);

  const sorted = [...messages].sort((a, b) => a.timestamp - b.timestamp || (a.id < b.id ? -1 : 1));
  sorted.forEach((message, i) => {
    const { people, from: writer } = message;
    const key = roomId(people);
    let room: Open | undefined;
    let joined: string[] = [];
    if (people.length > 1) {
      const everyone = [...new Set([...people, me])];
      const sign = message.group;
      const known = sign && bySign.get(sign.id);
      if (sign && !known) {
        // The message that adds people shows who was there before, and so proves where the group comes from
        const before = everyone.filter(p => !message.added?.includes(p));
        const sure = !!sign.from && before.includes(writer) && printOf(before) === sign.from;
        room = sign.from ? latest(r => r.from.has(sign.from!) && r.everyone.has(writer)) : undefined;
        if (!room) joined = everyone.filter(p => message.added?.includes(p));
        room ??= begin(sure && before.includes(me) ? roomId(before.filter(p => p !== me)) : signId(sign.id), everyone, sure ? [sign.from!] : []);
        bySign.set(sign.id, room);
        room.signs.push(sign);
        room.ids.push(signId(sign.id));
      } else if (known?.everyone.has(writer)) {
        room = known;
      }
      if (room) {
        const fresh = everyone.filter(p => !room!.everyone.has(p));
        if (!blocked.has(writer) && room.everyone.size + fresh.length <= MAX_GROUP + 1) {
          for (const person of fresh) room.everyone.add(person);
          if (fresh.length) joined = fresh;
        }
      }
      const print = printOf(everyone);
      room ??= latest(r => r.sets.size > 0 && r.everyone.size === everyone.length && everyone.every(p => r.everyone.has(p)))
        ?? latest(r => r.sets.has(key) || (r.from.has(print) && everyone.every(p => r.everyone.has(p))))
        ?? begin(key, everyone, [print]);
      room.sets.add(key);
    } else {
      room = latest(r => r.ids[0] === key) ?? begin(key, people, []);
    }
    room.messages.push(joined.length ? { ...message, joined } : message);
    room.at = i;
  });

  return rooms.map(room => {
    const ids = [...new Set(room.ids)];
    const sign = room.signs[0];
    const people = room.everyone.size > 1 ? [...room.everyone].filter(p => p !== me).sort() : [...room.everyone];
    return {
      id: ids[0], ids, people,
      // Once the group has grown, its beginning goes along with the sign, for whoever missed the first message
      ...(sign ? { group: { id: sign.id, ...(sign.from ?? [...room.from][0] ? { from: sign.from ?? [...room.from][0] } : {}) } } : {}),
      subject: room.messages.findLast(m => m.subject)?.subject ?? '',
      messages: room.messages,
      lastMessage: room.messages.at(-1) ?? null,
    };
  }).sort((a, b) => (b.lastMessage?.timestamp ?? 0) - (a.lastMessage?.timestamp ?? 0));
}

// Where a list of people leads: the newest conversation that has just them now
export const roomWith = (rooms: Conversation[], people: string[]): Conversation | undefined => {
  const id = roomId(people);
  return rooms.find(room => roomId(room.people) === id);
};

// Who came into the group since the user last wrote there, and would get what is written now
export function newSince({ people, messages }: Pick<Conversation, 'people' | 'messages'>, me: string): string[] {
  const own = messages.filter(m => m.from === me);
  const met = new Set(own.flatMap(m => m.people));
  return own.length && people.length > 1 ? people.filter(p => !met.has(p)) : [];
}

// In a group only the messages of a blocked person go away
export function withoutBlocked(rooms: Conversation[], blocked: ReadonlySet<string>): Conversation[] {
  return rooms.flatMap(room => {
    if (!room.people.some(p => blocked.has(p))) return room;
    const messages = room.people.length > 1 ? room.messages.filter(m => !blocked.has(m.from)) : [];
    return messages.length ? { ...room, messages, lastMessage: messages.at(-1) ?? null } : [];
  });
}
