import type { NostrEvent } from 'nostr-tools';
import type { NewPoll } from '../events/poll';
import type { Clip } from '../clip/clip';
import { readSealed, writeSealed } from './sealedStore';
import { alone } from './alone';

// Posts that wait. Nobody else is to see them yet, so they are encrypted like the notes to oneself (see keptNotes.ts).
export const draftsKey = (pubkey: string) => `nostru:drafts:${pubkey}`;
export const DRAFTS_LABEL = 'nostru:drafts-v1';

export interface DraftPicture {
  name: string;
  alt: string;
  type: string;
  width: number;
  height: number;
  hash: string;
  key: string;   // what opens it, see draftPictures.ts
  nonce: string;
}

export interface Draft {
  id: string;
  at: number; // when it was saved, in seconds
  text: string;
  pictures: DraftPicture[];
  quote?: NostrEvent;     // the post it is about
  clip?: Clip;            // words from a web page, which can go out as a highlight
  asMark?: boolean;
  poll?: NewPoll;         // the answers, when the text is a question
  source?: string | null; // the page that something in it comes from
  scheduled?: boolean;    // a signed copy waits in scheduled.ts
}

export const newDraftId = () => crypto.randomUUID();

export async function getDrafts(pubkey: string, secretHex: string): Promise<Draft[]> {
  const plain = await readSealed(draftsKey(pubkey), secretHex, DRAFTS_LABEL);
  return plain ? JSON.parse(plain) as Draft[] : [];
}

const change = (pubkey: string, secretHex: string, how: (before: Draft[]) => Draft[]) => alone('nostru:drafts', async () => {
  const after = how(await getDrafts(pubkey, secretHex));
  await writeSealed(pubkey, draftsKey(pubkey), secretHex, DRAFTS_LABEL, after.length ? JSON.stringify(after) : null);
});

// The newest first
export const putDraft = (pubkey: string, secretHex: string, draft: Draft) =>
  change(pubkey, secretHex, before => [draft, ...before.filter(d => d.id !== draft.id)]);

export const dropDrafts = (pubkey: string, secretHex: string, ids: string[]) =>
  change(pubkey, secretHex, before => before.filter(d => !ids.includes(d.id)));

export const markScheduled = (pubkey: string, secretHex: string, id: string, scheduled: boolean) =>
  change(pubkey, secretHex, before => before.map(d => (d.id === id ? { ...d, scheduled } : d)));
