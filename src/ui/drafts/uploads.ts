import { useCallback, useEffect, useState } from 'react';
import type { NostrEvent } from 'nostr-tools';
import { withClient } from '../../core/events/client';
import type { Post } from '../../core/events/publish';
import { addUpload, dropUpload, getUploads, isGoing, uploadsKey, type FileOnItsWay, type Uploading } from '../../core/store/uploads';
import { putPicture } from '../../core/store/draftPictures';
import { POST_OUT } from '../../core/notify/postOut';
import type { UploadNews, UploadOrder } from '../../core/media/uploader';
import type { DraftPicture } from '../../core/store/drafts';
import type { PlannedFile } from '../media/usePictures';
import { useAccount } from '../context/AccountContext';

// The posts of this account whose video is on its way, also after the panel was closed and opened again
export function useUploads() {
  const { session } = useAccount();
  const me = session.status === 'unlocked' ? session.account.pubkey : '';
  const [uploads, setUploads] = useState<Uploading[]>([]);
  const [parts, setParts] = useState<Record<string, number>>({});

  useEffect(() => {
    setUploads([]);
    if (!me) return;
    let gone = false;
    const load = () => { getUploads(me).then(list => { if (!gone) setUploads(list); }).catch(() => { /* shown at the next change */ }); };
    const onStored = (c: Record<string, chrome.storage.StorageChange>) => { if (uploadsKey(me) in c) load(); };
    const onNews = (news: UploadNews) => { if (news?.type === 'uploads:progress') setParts(before => ({ ...before, [news.id]: news.part })); };
    load();
    chrome.storage.local.onChanged.addListener(onStored);
    chrome.runtime.onMessage.addListener(onNews);
    return () => { gone = true; chrome.storage.local.onChanged.removeListener(onStored); chrome.runtime.onMessage.removeListener(onNews); };
  }, [me]);

  // kept: the same files as they lie with the draft
  const begin = useCallback(async (id: string, post: Post, files: PlannedFile[], servers: string[], until: number, kept: DraftPicture[], at?: number) => {
    const ready: FileOnItsWay[] = [];
    for (const { file, video, optional, authorization } of files) {
      const { bytes, hash, type } = file;
      const { key, nonce } = kept.findLast(k => k.hash === hash) ?? await putPicture(me, id, file);
      ready.push({ hash, type, size: bytes.length, video, ...(optional ? { optional } : {}), key, nonce, authorization });
    }
    const content = post.content.trim();
    await addUpload(me, { id, post: { kind: post.kind, content, tags: await withClient(post.kind, post.tags) }, ...(at ? { at } : {}), files: ready, servers, until });
  }, [me]);

  // Ends it, or forgets one that failed. The draft stays.
  const drop = useCallback(async (id: string) => {
    await dropUpload(me, id);
    await chrome.runtime.sendMessage({ type: 'uploads:stop', id } satisfies UploadOrder).catch(() => { /* it is not running any more */ });
  }, [me]);

  return { uploads, going: uploads.filter(u => !u.why), failed: uploads.filter(u => u.why), partOf: (u: Uploading) => (isGoing(u) ? parts[u.id] ?? 0 : 1), begin, drop };
}

export type Uploads = ReturnType<typeof useUploads>;

// Calls back with a post that the background sent
export function usePostOut(tell: (event: NostrEvent) => void) {
  const { session } = useAccount();
  const me = session.status === 'unlocked' ? session.account.pubkey : '';
  useEffect(() => {
    const onNews = (news: { type?: string; pubkey?: string; event?: NostrEvent }) => { if (news?.type === POST_OUT && news.pubkey === me && news.event) tell(news.event); };
    chrome.runtime.onMessage.addListener(onNews);
    return () => chrome.runtime.onMessage.removeListener(onNews);
  }, [me, tell]);
}
