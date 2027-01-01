import type { NostrEvent } from 'nostr-tools';
import type { Post } from '../events/publish';
import { alone } from './alone';

// Posts whose video is still on its way to a server. The bytes lie encrypted with the pictures of the draft that the post
// was made from (draftPictures.ts), and the draft stays until the post is out, so that nothing is lost in between.
const START = 'nostru:uploads:';
export const uploadsKey = (pubkey: string) => `${START}${pubkey}`;
export const isUploadsKey = (key: string) => key.startsWith(START);

export interface FileOnItsWay {
  hash: string;
  type: string;
  size: number;
  video: boolean;        // goes to one server, with its progress. A picture goes to all of them.
  optional?: boolean;    // what shows before someone plays the video: the post is fine without
  key: string;           // what opens it here
  nonce: string;
  authorization: string; // what lets it onto the servers
}

export interface Uploading {
  id: string;            // of the draft
  post: Post;            // with a stand-in for each address that is not known yet, see core/media/standIn.ts
  at?: number;           // when it is to go out, if not at once
  files: FileOnItsWay[];
  servers: string[];
  until: number;         // after that the servers want to be asked anew
  urls?: Record<string, string[]>; // by hash, once all is there
  event?: NostrEvent;    // signed once, so that a second try never makes a second post
  why?: string;          // it did not work, and the user has not seen this yet
  told?: boolean;        // that the post waits until the account is open
}

export async function getUploads(pubkey: string): Promise<Uploading[]> {
  const key = uploadsKey(pubkey);
  return ((await chrome.storage.local.get(key))[key] as Uploading[] | undefined) ?? [];
}

const change = (pubkey: string, how: (before: Uploading[]) => Uploading[]) => alone('nostru:uploads', async () => {
  const after = how(await getUploads(pubkey));
  await (after.length ? chrome.storage.local.set({ [uploadsKey(pubkey)]: after }) : chrome.storage.local.remove(uploadsKey(pubkey)));
});

export const addUpload = (pubkey: string, upload: Uploading) => change(pubkey, before => [...before.filter(u => u.id !== upload.id), upload]);
export const changeUpload = (pubkey: string, id: string, now: Partial<Uploading>) => change(pubkey, before => before.map(u => (u.id === id ? { ...u, ...now } : u)));
export const dropUpload = (pubkey: string, id: string) => change(pubkey, before => before.filter(u => u.id !== id));

export const isGoing = (upload: Uploading) => !upload.urls && !upload.why;
