import { unlockedKey } from '../wallet/storage';
import { readSealed, writeSealed } from './sealedStore';

// What was begun on the page Help Nostru grow and not sent. Encrypted like the drafts.
export const feedbackKey = (pubkey: string) => `nostru:feedback:${pubkey}`;
export const FEEDBACK_LABEL = 'nostru:feedback-v1';

let last: Promise<unknown> = Promise.resolve(); // one after the other, or an older text could come last
function next<T>(work: () => Promise<T>): Promise<T> {
  const done = last.catch(() => { /* the next one starts anyway */ }).then(work);
  last = done;
  return done;
}

export const getFeedback = (pubkey: string): Promise<string> => next(async () => {
  const key = await unlockedKey(pubkey);
  return (key && await readSealed(feedbackKey(pubkey), key, FEEDBACK_LABEL)) || '';
});

export const saveFeedback = (pubkey: string, text: string): Promise<void> => next(async () => {
  const key = await unlockedKey(pubkey);
  if (key) await writeSealed(pubkey, feedbackKey(pubkey), key, FEEDBACK_LABEL, text || null);
});
