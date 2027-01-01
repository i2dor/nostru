import { useCallback, useEffect, useRef, useState, type ClipboardEvent, type DragEvent, type SyntheticEvent } from 'react';
import type NDK from '@nostr-dev-kit/ndk';
import { useNDK } from '../../core/ndk';
import { fetchLatestEvent, onPublished } from '../../core/events/fetch';
import { DEFAULT_SERVERS, SERVERS_KIND, pictureTag, serversIn, uploadPicture, type Upload } from '../../core/media/blossom';
import { preparePicture, type Picture } from '../../core/media/prepare';
import { fetchPicture } from '../../core/clip/clip';
import { getMediaServers, mediaServersKey } from '../../core/store/mediaServers';
import { getShowAlt, setShowAlt } from '../../core/store/settings';
import { useStoredFlag } from '../feed/hooks';

export const MAX_PICTURES = 10;

// Where the account's pictures go: what was chosen in Nostru, or else the public list of the account, or else the
// ones that Nostru starts with. null while Nostru looks.
const LONGEST_MS = 6000;

// Where the user's pictures and files go: what is saved here, or their public list, or the usual ones
export async function findMediaServers(ndk: NDK, pubkey: string): Promise<string[]> {
  const look = async () => {
    const saved = await getMediaServers(pubkey);
    if (saved.length) return saved;
    const found = await fetchLatestEvent(ndk, { kinds: [SERVERS_KIND], authors: [pubkey] });
    const listed = found.status === 'found' ? serversIn(found.event.tags) : [];
    return listed.length ? listed : DEFAULT_SERVERS;
  };
  return Promise.race([look().catch(() => DEFAULT_SERVERS), new Promise<string[]>(resolve => { setTimeout(() => resolve(DEFAULT_SERVERS), LONGEST_MS); })]);
}

export function useMediaServers(pubkey: string | null, active: boolean): string[] | null {
  const { ndk } = useNDK();
  const [servers, setServers] = useState<string[] | null>(null);

  useEffect(() => {
    setServers(null);
    if (!ndk || !pubkey || !active) return;
    let gone = false;
    const refresh = () => { void findMediaServers(ndk, pubkey).then(list => { if (!gone) setServers(list); }); };
    refresh();
    const onStored = (c: Record<string, chrome.storage.StorageChange>) => { if (mediaServersKey(pubkey) in c) refresh(); };
    chrome.storage.local.onChanged.addListener(onStored);
    const stop = onPublished((author, kind) => { if (author === pubkey && kind === SERVERS_KIND) refresh(); });
    return () => { gone = true; stop(); chrome.storage.local.onChanged.removeListener(onStored); };
  }, [ndk, pubkey, active]);

  return servers;
}

export interface Attached {
  id: number;
  name: string;
  alt: string;
  picture?: Picture;
  preview?: string;
  error?: string;
}

let lastId = 0;

// The pictures of a post that is being written. They stay on the device until the post goes out.
export function usePictures(pubkey: string | null, active: boolean) {
  const { ndk } = useNDK();
  const [items, setItems] = useState<Attached[]>([]);
  const servers = useMediaServers(pubkey, active || items.length > 0);
  const [note, setNote] = useState('');
  const showAlt = useStoredFlag('settings', getShowAlt);
  const previews = useRef(new Set<string>());
  const sent = useRef(new Map<string, Upload>()); // by hash, so that a second try does not send them again

  const clear = useCallback(() => {
    for (const url of previews.current) URL.revokeObjectURL(url);
    previews.current.clear();
    sent.current.clear();
    setItems([]);
    setNote('');
  }, []);
  useEffect(() => clear, [clear, pubkey]); // another account starts without them

  const add = useCallback((files: File[], alt = ''): number[] => {
    const ids: number[] = [];
    const room = Math.max(0, MAX_PICTURES - items.length);
    setNote(files.length > room ? `A post takes up to ${MAX_PICTURES} pictures.` : '');
    for (const file of files.slice(0, room)) {
      const id = ++lastId;
      ids.push(id);
      setItems(list => [...list, { id, name: file.name, alt }]);
      const change = (part: Partial<Attached>) => setItems(list => list.map(item => (item.id === id ? { ...item, ...part } : item)));
      preparePicture(file).then(picture => {
        const preview = URL.createObjectURL(new Blob([picture.bytes], { type: picture.type }));
        previews.current.add(preview);
        change({ picture, preview });
      }).catch((err: unknown) => change({ error: err instanceof Error ? err.message : 'This picture cannot be opened.' }));
    }
    return ids;
  }, [items.length]);

  // Pictures of a saved draft, which are clean already
  const restore = useCallback((saved: (Picture & { name: string; alt: string })[]) => setItems(list => [...list, ...saved.map(({ name, alt, ...picture }) => {
    const preview = URL.createObjectURL(new Blob([picture.bytes], { type: picture.type }));
    previews.current.add(preview);
    return { id: ++lastId, name, alt, picture, preview };
  })]), []);

  const remove = useCallback((id: number) => setItems(list => list.filter(item => item.id !== id)), []);
  const describe = useCallback((id: number, alt: string) => setItems(list => list.map(item => (item.id === id ? { ...item, alt } : item))), []);

  // Gives what the post says about its pictures, and a line for each server that does not have them all
  const upload = useCallback(async (): Promise<{ urls: string[]; tags: string[][]; failed: string[]; descriptions: string[] }> => {
    const out = { urls: [] as string[], tags: [] as string[][], failed: [] as string[] };
    for (const { picture, alt } of items) {
      if (!picture) continue;
      if (!ndk || !servers) throw new Error('Try again in a moment.');
      const done = sent.current.get(picture.hash) ?? await uploadPicture(ndk, picture, servers);
      sent.current.set(picture.hash, done);
      if (out.urls.includes(done.urls[0])) continue; // the same picture twice
      out.urls.push(done.urls[0]);
      out.tags.push(pictureTag(picture, done.urls, alt));
      out.failed.push(...done.failed);
    }
    return { ...out, failed: [...new Set(out.failed)], descriptions: showAlt ? items.map(item => item.alt) : [] };
  }, [items, ndk, servers, showAlt]);

  const count = items.filter(item => item.picture).length;
  // A picture that could not be used blocks the post until it is taken out, so that nobody posts without it by mistake
  const ready = items.length === 0 || (count === items.length && servers !== null);
  return { items, note, servers, count, ready, add, restore, remove, describe, showAlt, setShowAlt, upload, clear };
}

export type Pictures = ReturnType<typeof usePictures>;

// For a text box: pictures that are pasted into it or dropped on it join the post
export const takesPictures = (add: (files: File[]) => unknown) => takesFiles(add, file => file.type.startsWith('image/'));

export function takesFiles(add: (files: File[]) => unknown, wanted: (file: File) => boolean = () => true) {
  const take = (e: SyntheticEvent, data: DataTransfer) => {
    const files = Array.from(data.files).filter(wanted);
    if (files.length === 0) return;
    e.preventDefault();
    add(files);
  };
  return {
    onPaste: (e: ClipboardEvent) => take(e, e.clipboardData),
    onDrop: (e: DragEvent) => take(e, e.dataTransfer),
    onDragOver: (e: DragEvent) => { if (e.dataTransfer.types.includes('Files')) e.preventDefault(); },
  };
}

// A GIF of the collection joins like any other picture: cleaned, and sent to the user's own servers. So the readers do
// not have to ask the site that it came from.
export async function addGifTo(add: (files: File[]) => unknown, gif: string): Promise<void> {
  const file = await fetchPicture(gif).catch(() => { throw new Error('The site did not give this GIF. It may be gone.'); });
  add([file]);
}
