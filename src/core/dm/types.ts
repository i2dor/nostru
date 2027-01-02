import type { GroupSign } from './groups';

export type DmProtocol = 'nip17' | 'nip04';

export interface DecryptedMessage {
  id: string;
  from: string;
  people: string[]; // everyone else in the conversation, in order; the user alone in notes to oneself
  content: string;
  timestamp: number;
  protocol: DmProtocol;
  subject?: string; // a new name for the conversation
  file?: SentFile;
  type?: 'reaction' | 'deletion'; // nothing here: a message
  about?: string[]; // the message it answers or reacts to, or what it takes back
  group?: GroupSign; // which group it belongs to, when Nostru wrote it
  added?: string[]; // the people whom it brings into the group
  edited?: string;  // the message that it stands for, by the same person, who wrote it again
  expires?: number; // when it goes away
  join?: string;    // asks to be let into a group, with the word from a link
}

// A file that lies encrypted on a server, with what opens it
export interface SentFile {
  urls: string[];
  type: string;
  key: string;   // hex
  nonce: string; // hex
  hash?: string; // SHA-256 of what lies on the server
  size?: number;
  width?: number;
  height?: number;
  name?: string;
}

export interface Reaction { emoji: string; from: string; id: string }

// A message as it stands now, with what people said about it since
export interface TalkMessage extends DecryptedMessage {
  reactions: Reaction[];
  was?: string[]; // the ids that it had before it was edited
  joined?: string[]; // who came into the group with it, whether it says so or not
}

export interface Conversation {
  id: string;       // the people in it, or the sign of the group, see rooms.ts
  ids: string[];    // all that it is known by, this one first
  group?: GroupSign;
  people: string[];
  subject: string;
  messages: TalkMessage[];
  lastMessage: TalkMessage | null;
}
