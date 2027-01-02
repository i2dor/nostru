import { useCallback, useEffect, useRef, useState, type ClipboardEvent, type DragEvent, type SyntheticEvent } from 'react';
import type NDK from '@nostr-dev-kit/ndk';
import { useNDK } from '../../core/ndk';
import { fetchLatestEvent, onPublished } from '../../core/events/fetch';
import { DEFAULT_SERVERS, SERVERS_KIND, VIDEO_SECONDS, permission, pictureTag, serversIn, signUploadWith, uploadPicture, uploadVideo, uploadVoice, type Upload } from '../../core/media/blossom';
import { shapeOf } from '../../core/media/shape';
import { isSound, prepareVoice } from '../../core/media/voice';
import { standIn } from '../../core/media/standIn';
import { preparePicture, type Picture } from '../../core/media/prepare';
import { addressOf, isVideo, looksLikeVideo, posterOf, prepareVideo } from '../../core/media/prepareVideo';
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
  hint?: string;
  error?: string;
}

// A file that goes up in the background, with what lets it onto the servers
export interface PlannedFile { file: Picture; video: boolean; optional?: boolean; authorization: string }

// What everyone sees of a voice before they listen
const withShape = async (picture: Picture): Promise<Picture> => (isSound(picture.type) ? { ...picture, ...await shapeOf(picture.bytes) } : picture);

const prepare = async (file: File): Promise<{ picture: Picture; hint?: string }> => (
  isSound(file.type) ? { picture: await prepareVoice(file) } :
  await looksLikeVideo(file) ? prepareVideo(file) : { picture: await preparePicture(file) }
);

// A voice shows its words under itself
const described = (items: Attached[]) => items.filter(item => !(item.picture && isSound(item.picture.type))).map(item => item.alt);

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
  const posters = useRef(new Map<string, string[]>()); // of videos, by the hash of the video
  const [progress, setProgress] = useState<{ id: number; part: number } | null>(null); // of the video that goes up now
  const sending = useRef<AbortController | null>(null);
  const stop = useCallback(() => sending.current?.abort(), []);

  const clear = useCallback(() => {
    for (const url of previews.current) URL.revokeObjectURL(url);
    previews.current.clear();
    sent.current.clear();
    posters.current.clear();
    sending.current?.abort();
    setItems([]);
    setNote('');
  }, []);
  useEffect(() => clear, [clear, pubkey]); // another account starts without them

  const add = useCallback((files: File[], alt = ''): number[] => {
    const ids: number[] = [];
    const room = Math.max(0, MAX_PICTURES - items.length);
    setNote(files.length > room ? `A post takes up to ${MAX_PICTURES} pictures and videos.` : '');
    for (const file of files.slice(0, room)) {
      const id = ++lastId;
      ids.push(id);
      setItems(list => [...list, { id, name: file.name, alt }]);
      const change = (part: Partial<Attached>) => setItems(list => list.map(item => (item.id === id ? { ...item, ...part } : item)));
      prepare(file).then(({ picture, hint }) => {
        const preview = addressOf(picture);
        previews.current.add(preview);
        change({ picture, preview, hint });
      }).catch((err: unknown) => change({ error: err instanceof Error ? err.message : 'This file cannot be opened.' }));
    }
    return ids;
  }, [items.length]);

  // Pictures of a saved draft, which are clean already
  const restore = useCallback((saved: (Picture & { name: string; alt: string })[]) => setItems(list => [...list, ...saved.map(({ name, alt, ...picture }) => {
    const preview = addressOf(picture);
    previews.current.add(preview);
    return { id: ++lastId, name, alt, picture, preview };
  })]), []);

  const remove = useCallback((id: number) => setItems(list => list.filter(item => item.id !== id)), []);
  const describe = useCallback((id: number, alt: string) => setItems(list => list.map(item => (item.id === id ? { ...item, alt } : item))), []);

  const uploadWithProgress = async (ndk: NDK, id: number, video: Picture, servers: string[]): Promise<Upload> => {
    const control = new AbortController();
    sending.current = control;
    setProgress({ id, part: 0 });
    try {
      return await uploadVideo(ndk, video, servers, { onProgress: part => setProgress({ id, part }), signal: control.signal });
    } finally {
      sending.current = null;
      setProgress(null);
    }
  };

  // Gives what the post says about its pictures, and a line for each server that does not have them all
  const upload = useCallback(async (): Promise<{ urls: string[]; tags: string[][]; failed: string[]; descriptions: string[] }> => {
    const out = { urls: [] as string[], tags: [] as string[][], failed: [] as string[] };
    for (const { id, picture, alt } of items) {
      if (!picture) continue;
      if (!ndk || !servers) throw new Error('Try again in a moment.');
      const video = isVideo(picture.type);
      const done = sent.current.get(picture.hash) ?? (video ? await uploadWithProgress(ndk, id, picture, servers) : isSound(picture.type) ? await uploadVoice(ndk, picture, servers) : await uploadPicture(ndk, picture, servers));
      sent.current.set(picture.hash, done);
      if (video && !posters.current.has(picture.hash)) {
        const poster = await posterOf(picture);
        posters.current.set(picture.hash, poster ? await uploadPicture(ndk, poster, servers).then(up => up.urls.slice(0, 2), () => []) : []);
      }
      if (out.urls.includes(done.urls[0])) continue; // the same picture twice
      out.urls.push(done.urls[0]);
      out.tags.push(pictureTag(await withShape(picture), done.urls, alt, posters.current.get(picture.hash)));
      out.failed.push(...done.failed);
    }
    return { ...out, failed: [...new Set(out.failed)], descriptions: showAlt ? described(items) : [] };
    // uploadWithProgress has nothing of its own
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [items, ndk, servers, showAlt]);

  // The same for a post that goes out once its video is there: its addresses come later, so others stand in for them
  const plan = useCallback(async () => {
    if (!ndk || !servers) throw new Error('Try again in a moment.');
    const sign = signUploadWith(ndk);
    const until = Math.floor(Date.now() / 1000) + VIDEO_SECONDS - 120;
    const out = { urls: [] as string[], tags: [] as string[][] };
    const files: PlannedFile[] = [];
    const take = async (file: Picture, what: 'picture' | 'video', optional = false) => {
      files.push({ file, video: what === 'video', optional, authorization: await permission(file, servers, sign, what, VIDEO_SECONDS) });
    };
    for (const { picture, alt } of items) {
      if (!picture || files.some(({ file }) => file.hash === picture.hash)) continue;
      if (isSound(picture.type)) { // small, and not for every server, so it goes up now
        const done = sent.current.get(picture.hash) ?? await uploadVoice(ndk, picture, servers);
        sent.current.set(picture.hash, done);
        out.urls.push(done.urls[0]);
        out.tags.push(pictureTag(await withShape(picture), done.urls, alt, []));
        continue;
      }
      const video = isVideo(picture.type);
      const poster = video ? await posterOf(picture) : null;
      if (poster) await take(poster, 'picture', true);
      await take(picture, video ? 'video' : 'picture');
      out.urls.push(standIn(picture.hash));
      out.tags.push(pictureTag(await withShape(picture), [standIn(picture.hash)], alt, poster ? [standIn(poster.hash)] : []));
    }
    return { ...out, failed: [] as string[], descriptions: showAlt ? described(items) : [], files, servers, until };
  }, [items, ndk, servers, showAlt]);

  const count = items.filter(item => item.picture).length;
  const voices = items.filter(item => item.picture && isSound(item.picture.type));
  const onlyVoice = items.length === 1 && voices.length === 1; // it can be a post by itself (NIP-A0)
  const hasVideo = items.some(item => item.picture && isVideo(item.picture.type));
  // A picture that could not be used blocks the post until it is taken out, so that nobody posts without it by mistake
  const ready = items.length === 0 || (count === items.length && servers !== null);
  return { items, note, servers, count, hasVideo, hasVoice: voices.length > 0, onlyVoice, ready, plan, progress, stop, add, restore, remove, describe, showAlt, setShowAlt, upload, clear };
}

export type Pictures = ReturnType<typeof usePictures>;

// For a text box: pictures, and videos where they fit, that are pasted into it or dropped on it join the post
export const takesPictures = (add: (files: File[]) => unknown, videosToo = false) => takesFiles(add, file => file.type.startsWith('image/') || (videosToo && isVideo(file.type)));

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
