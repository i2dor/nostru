import { readSealed, writeSealed } from './sealedStore';
import { goneIn } from '../dm/talk';
import type { DecryptedMessage } from '../dm/types';

// The user's own copy of the notes to oneself. Relays may drop old messages, and a note is there to stay. Encrypted with
// the same secret as the list of whose messages are welcome (see dmPeople.ts).
export const keptNotesKey = (pubkey: string) => `nostru:notes:${pubkey}`;
export const KEPT_NOTES_LABEL = 'nostru:notes-v1';

const isNote = (message: DecryptedMessage, me: string) => message.people.length === 1 && message.people[0] === me && message.from === me;

// What was deleted goes from the copy too. That it was deleted stays, since a relay may still give the note back.
export function mergeNotes(kept: DecryptedMessage[], found: DecryptedMessage[], me: string): DecryptedMessage[] {
  const all = new Map(kept.map(message => [message.id, message]));
  for (const message of found) if (isNote(message, me) && !all.has(message.id)) all.set(message.id, message);
  const gone = goneIn([...all.values()]);
  const left = [...all.values()].filter(message => !gone.has(message.id));
  return left.length === kept.length && left.every((message, i) => message === kept[i]) ? kept : left;
}

export async function getKeptNotes(pubkey: string, secretHex: string): Promise<DecryptedMessage[]> {
  const plain = await readSealed(keptNotesKey(pubkey), secretHex, KEPT_NOTES_LABEL);
  return plain ? JSON.parse(plain) as DecryptedMessage[] : [];
}

let last: Promise<unknown> = Promise.resolve(); // one after the other, so that no note is lost

export function keepNotes(pubkey: string, secretHex: string, found: DecryptedMessage[]): Promise<void> {
  const work = last.catch(() => { /* the next one starts anyway */ }).then(async () => {
    const before = await getKeptNotes(pubkey, secretHex);
    const after = mergeNotes(before, found, pubkey);
    if (after !== before) await writeSealed(pubkey, keptNotesKey(pubkey), secretHex, KEPT_NOTES_LABEL, JSON.stringify(after));
  });
  last = work;
  return work;
}
