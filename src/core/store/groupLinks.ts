import { alone } from './alone';
import { readSealed, writeSealed } from './sealedStore';
import { newToken } from '../dm/groups';
import type { Conversation, DecryptedMessage, TalkMessage } from '../dm/types';

// The links to groups that the user gave away from this computer, encrypted like the other lists about private messages
export const groupLinksKey = (pubkey: string) => `nostru:groupLinks:${pubkey}`;
export const GROUP_LINKS_LABEL = 'nostru:group-links-v1';
export const LINK_DAYS = 7;
const LATE_DAYS = 7; // so long a question that was asked in time still waits. Its date is the word of whoever asks.

export interface GivenLink { token: string; rooms: string[]; at: number } // rooms: the ids of the group; at: in seconds
export interface GroupLinks { links: GivenLink[]; no: string[] } // no: the messages that got no

const NONE: GroupLinks = { links: [], no: [] };
const ends = (link: GivenLink) => link.at + LINK_DAYS * 24 * 3600;
export const isHeard = (link: GivenLink, now = Date.now() / 1000) => ends(link) + LATE_DAYS * 24 * 3600 > now;

export async function getGroupLinks(pubkey: string, secretHex: string): Promise<GroupLinks> {
  const plain = await readSealed(groupLinksKey(pubkey), secretHex, GROUP_LINKS_LABEL);
  return plain ? { ...NONE, ...JSON.parse(plain) as Partial<GroupLinks> } : NONE;
}

export const changeGroupLinks = (pubkey: string, secretHex: string, how: (before: GroupLinks) => GroupLinks) => alone('nostru:groupLinks', async () => {
  const after = how(await getGroupLinks(pubkey, secretHex));
  await writeSealed(pubkey, groupLinksKey(pubkey), secretHex, GROUP_LINKS_LABEL, JSON.stringify(after)); // also when it is empty: a list that is not there is another thing
});

const change = changeGroupLinks;

const inRoom = (link: GivenLink, ids: string[]) => link.rooms.some(id => ids.includes(id));
export const linkOf = ({ links }: GroupLinks, ids: string[], now = Date.now() / 1000): GivenLink | undefined => links.find(link => inRoom(link, ids) && ends(link) > now);

// The same link while it is good, or a new one. Old ones stay for a while, since somebody may have asked in time.
export async function giveLink(pubkey: string, secretHex: string, ids: string[]): Promise<GivenLink> {
  const now = Math.floor(Date.now() / 1000);
  let given: GivenLink | undefined;
  await change(pubkey, secretHex, before => {
    given = linkOf(before, ids, now) ?? { token: newToken(), rooms: ids, at: now };
    return { ...before, links: [given, ...before.links.filter(link => link !== given && link.token !== given!.token && isHeard(link, now))] };
  });
  return given!;
}

export const stopLinks = (pubkey: string, secretHex: string, ids: string[]) =>
  change(pubkey, secretHex, before => ({ ...before, links: before.links.filter(link => !inRoom(link, ids)) }));

export const sayNo = (pubkey: string, secretHex: string, messageId: string) =>
  change(pubkey, secretHex, before => ({ ...before, no: [...before.no.filter(id => id !== messageId), messageId].slice(-500) }));

const linkFor = ({ links }: GroupLinks, { join, timestamp, type }: Pick<DecryptedMessage, 'join' | 'timestamp' | 'type'>) =>
  (join && !type ? links.find(link => link.token === join && timestamp >= link.at - 600 && timestamp <= ends(link) && isHeard(link)) : undefined);

// Somebody asks with a link that the user gave away
export const isAsking = (given: GroupLinks, message: DecryptedMessage, me: string): boolean => message.from !== me && !!linkFor(given, message);

export interface Ask { message: TalkMessage; room: Conversation }

// Who waits for an answer: one line for each person and group, the newest
export function asksIn(rooms: Conversation[], given: GroupLinks, me: string): Ask[] {
  const asks = new Map<string, Ask>();
  for (const { messages, people } of rooms) {
    if (people.length !== 1) continue;
    for (const message of messages) {
      const link = message.from === me ? undefined : linkFor(given, message);
      const room = link && rooms.find(r => inRoom(link, r.ids));
      if (room && !room.people.includes(message.from) && !given.no.includes(message.id)) asks.set(`${message.from} ${room.id}`, { message, room });
    }
  }
  return [...asks.values()].sort((a, b) => b.message.timestamp - a.message.timestamp);
}
