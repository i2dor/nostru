export type DmProtocol = 'nip17' | 'nip04';

export interface DecryptedMessage {
  id: string;
  from: string;
  to: string;
  content: string;
  timestamp: number;
  protocol: DmProtocol;
  toGroup?: boolean; // more than one person got it
}

export interface Conversation {
  peerPubkey: string;
  messages: DecryptedMessage[];
  lastMessage: DecryptedMessage | null;
}
