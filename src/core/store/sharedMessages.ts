import type { Marks } from '../sync/marks';
import { alone } from './alone';
import { readSealed, writeSealed } from './sealedStore';

// What the user did with their messages is on their relays too, when they want it (see core/dm/share.ts)
export const sharedMessagesKey = (pubkey: string) => `nostru:sharedMessages:${pubkey}`;

export interface SharedMessages {
  on: boolean;
  seen: Record<string, string>; // the last event of each kind of copy that was read or sent
  at: Record<string, number>;   // its date
  same: Record<string, string>; // a fingerprint of what it held
}

export async function getSharedMessages(pubkey: string): Promise<SharedMessages> {
  const key = sharedMessagesKey(pubkey);
  return { on: false, seen: {}, at: {}, same: {}, ...(await chrome.storage.local.get(key))[key] as Partial<SharedMessages> | undefined };
}

export const changeSharedMessages = (pubkey: string, part: Partial<SharedMessages>) => alone('nostru:sharedMessages', async () => {
  await chrome.storage.local.set({ [sharedMessagesKey(pubkey)]: { ...await getSharedMessages(pubkey), ...part } });
});

// What all computers of the user said so far, encrypted like the lists themselves. null: nothing yet.
export const messageMarksKey = (pubkey: string) => `nostru:messageMarks:${pubkey}`;
export const MESSAGE_MARKS_LABEL = 'nostru:message-marks-v1';

export async function getMessageMarks(pubkey: string, secretHex: string): Promise<Marks | null> {
  const plain = await readSealed(messageMarksKey(pubkey), secretHex, MESSAGE_MARKS_LABEL);
  return plain ? JSON.parse(plain) as Marks : null;
}

export const saveMessageMarks = (pubkey: string, secretHex: string, marks: Marks) =>
  writeSealed(pubkey, messageMarksKey(pubkey), secretHex, MESSAGE_MARKS_LABEL, JSON.stringify(marks));
