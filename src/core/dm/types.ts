export type DmProtocol = 'nip17' | 'nip04';

export interface DecryptedMessage {
  id: string;
  from: string;
  to: string;
  content: string;
  timestamp: number;
  protocol: DmProtocol;
  toGroup?: boolean; // more than one person got it
  type?: 'reaction' | 'deletion'; // nothing here: a message
  about?: string[]; // the message it answers or reacts to, or what it takes back
}

export interface Reaction { emoji: string; from: string; id: string }

// A message as it stands now, with what people said about it since
export interface TalkMessage extends DecryptedMessage {
  reactions: Reaction[];
}

export interface Conversation {
  peerPubkey: string;
  messages: TalkMessage[];
  lastMessage: TalkMessage | null;
}
