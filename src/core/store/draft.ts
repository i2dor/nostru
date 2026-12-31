import { seal, unseal } from '../keys/seal';
import { SEALED, unlockedKey } from '../wallet/storage';

// What stands in the box for a new post. Encrypted like the drafts, so that nobody reads it while the account is closed.
export const BOX_LABEL = 'nostru:box-v1';
export const boxKey = (pubkey: string) => `composer_draft:${pubkey}`;

let last: Promise<unknown> = Promise.resolve(); // one after the other, or an older text could come last
function next<T>(work: () => Promise<T>): Promise<T> {
  const done = last.catch(() => { /* the next one starts anyway */ }).then(work);
  last = done;
  return done;
}

async function write(pubkey: string, text: string): Promise<void> {
  if (!text) { await chrome.storage.local.remove(boxKey(pubkey)); return; }
  const key = await unlockedKey(pubkey);
  if (key) await chrome.storage.local.set({ [boxKey(pubkey)]: SEALED + await seal(text, key, BOX_LABEL) });
}

export const saveDraft = (pubkey: string, text: string): Promise<void> => next(() => write(pubkey, text));
export const clearDraft = (pubkey: string): Promise<void> => saveDraft(pubkey, '');

export const getDraft = (pubkey: string): Promise<string> => next(async () => {
  const saved = (await chrome.storage.local.get(boxKey(pubkey)))[boxKey(pubkey)] as string | undefined;
  if (!saved) return '';
  if (!saved.startsWith(SEALED)) { // from a version before 0.1.45
    await write(pubkey, saved);
    return saved;
  }
  const key = await unlockedKey(pubkey);
  return (key && await unseal(saved.slice(SEALED.length), key, BOX_LABEL)) || '';
});
