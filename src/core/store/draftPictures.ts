import type { Bytes } from '../media/clean';
import { lockFile, unlockFile } from '../dm/files';

// The pictures of saved drafts. They are too large for chrome.storage.local, so they lie in a database of the browser,
// each encrypted with a key of its own. The keys are in the drafts, which are encrypted with the account's key.
const DB = 'nostru-drafts';
const STORE = 'pictures';

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const asked = indexedDB.open(DB, 1);
    asked.onupgradeneeded = () => { asked.result.createObjectStore(STORE); };
    asked.onsuccess = () => resolve(asked.result);
    asked.onerror = () => reject(asked.error);
  });
}

async function inStore<T>(mode: IDBTransactionMode, what: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await open();
  try {
    return await new Promise<T>((resolve, reject) => {
      const work = db.transaction(STORE, mode);
      const asked = what(work.objectStore(STORE));
      work.oncomplete = () => resolve(asked.result);
      work.onerror = work.onabort = () => reject(work.error ?? new Error('There is no room for the pictures.'));
    });
  } finally {
    db.close();
  }
}

const placeOf = (pubkey: string, draftId: string, hash = '') => `${pubkey}:${draftId}:${hash}`;
const under = (start: string) => IDBKeyRange.bound(start, `${start}\uffff`);

export async function putPicture(pubkey: string, draftId: string, { bytes, hash }: { bytes: Bytes; hash: string }): Promise<{ key: string; nonce: string }> {
  const { locked, key, nonce } = await lockFile(bytes);
  await inStore('readwrite', store => store.put(locked, placeOf(pubkey, draftId, hash)));
  return { key, nonce };
}

export async function getPicture(pubkey: string, draftId: string, { hash, key, nonce }: { hash: string; key: string; nonce: string }): Promise<Bytes | null> {
  const locked = await inStore<Bytes | undefined>('readonly', store => store.get(placeOf(pubkey, draftId, hash)));
  return locked ? unlockFile(locked, key, nonce) : null;
}

// For a second draft with the same pictures. One that is not here stays as it is named.
export async function copyPictures<T extends { hash: string; key: string; nonce: string }>(pubkey: string, from: string, to: string, pictures: T[]): Promise<T[]> {
  const copied: T[] = [];
  for (const picture of pictures) {
    const bytes = picture.key ? await getPicture(pubkey, from, picture).catch(() => null) : null;
    copied.push(bytes ? { ...picture, ...await putPicture(pubkey, to, { bytes, hash: picture.hash }) } : { ...picture, key: '', nonce: '' });
  }
  return copied;
}

export const dropPictures = (pubkey: string, draftId: string) => inStore('readwrite', store => store.delete(under(placeOf(pubkey, draftId))));

export const dropAllPictures = (pubkey: string) => inStore('readwrite', store => store.delete(under(`${pubkey}:`)));
