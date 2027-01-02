import { useCallback, useEffect, useState } from 'react';
import { bytesToHex } from '../../core/keys';
import { dropDrafts, draftsKey, getDrafts, isHere, markScheduled, putDraft, type Draft, type DraftPicture } from '../../core/store/drafts';
import { dropPictures, getPicture, putPicture } from '../../core/store/draftPictures';
import { getScheduled, schedule, scheduledKey, unschedule, type Scheduled } from '../../core/store/scheduled';
import type { Picture } from '../../core/media/prepare';
import type { NostrEvent } from 'nostr-tools';
import { useAccount } from '../context/AccountContext';

export type DescribedPicture = Picture & { name: string; alt: string };

// The posts of this account that wait, those with a time of their own apart
export function useDrafts() {
  const { session } = useAccount();
  const me = session.status === 'unlocked' ? session.account.pubkey : '';
  const secret = session.status === 'unlocked' ? bytesToHex(session.privkey ?? session.clientKey) : '';
  const [state, setState] = useState<{ drafts: Draft[]; scheduled: Scheduled[] }>({ drafts: [], scheduled: [] });

  useEffect(() => {
    setState({ drafts: [], scheduled: [] });
    if (!me) return;
    let gone = false;
    const load = async () => {
      // In this order: a draft gets its mark after the post is in the list, so one with a mark and no post went out
      const all = await getDrafts(me, secret);
      const scheduled = await getScheduled(me);
      if (gone) return;
      const out = all.filter(d => d.scheduled && !scheduled.some(s => s.id === d.id)).map(d => d.id);
      setState({ drafts: all.filter(d => !out.includes(d.id)), scheduled });
      if (!out.length) return;
      await dropDrafts(me, secret, out);
      for (const id of out) await dropPictures(me, id);
    };
    const start = () => { load().catch(() => { /* shown at the next change */ }); };
    const onStored = (c: Record<string, chrome.storage.StorageChange>) => { if (draftsKey(me) in c || scheduledKey(me) in c) start(); };
    start();
    chrome.storage.local.onChanged.addListener(onStored);
    return () => { gone = true; chrome.storage.local.onChanged.removeListener(onStored); };
  }, [me, secret]);

  // With the pictures as they are now; those that the draft had before and has no more go away
  // `elsewhere`: those whose bytes are on another computer, which the draft still has there
  const save = useCallback(async (draft: Omit<Draft, 'pictures' | 'at'>, pictures: DescribedPicture[], elsewhere: DraftPicture[] = []): Promise<DraftPicture[]> => {
    await dropPictures(me, draft.id);
    const kept: DraftPicture[] = [];
    for (const { bytes, ...about } of pictures) kept.push({ ...about, ...await putPicture(me, draft.id, { bytes, hash: about.hash }) });
    await putDraft(me, secret, { ...draft, at: Math.floor(Date.now() / 1000), pictures: [...kept, ...elsewhere] });
    return kept;
  }, [me, secret]);

  const remove = useCallback(async (id: string) => {
    await dropDrafts(me, secret, [id]);
    await dropPictures(me, id);
  }, [me, secret]);

  const picturesOf = useCallback(async (draft: Draft): Promise<DescribedPicture[]> => {
    const found = await Promise.all(draft.pictures.filter(isHere).map(async ({ key, nonce, ...about }) => {
      const bytes = await getPicture(me, draft.id, { hash: about.hash, key, nonce });
      return bytes && { ...about, bytes, type: about.type as Picture['type'] };
    }));
    return found.filter(picture => picture !== null);
  }, [me]);

  const setTime = useCallback(async (id: string, event: NostrEvent) => {
    await schedule(me, id, event);
    await markScheduled(me, secret, id, true);
  }, [me, secret]);

  // false: too late, it went out meanwhile
  const stop = useCallback(async (id: string): Promise<boolean> => {
    await markScheduled(me, secret, id, false); // first, or it would look as if it went out
    if (await unschedule(me, id)) return true;
    await remove(id);
    return false;
  }, [me, secret, remove]);

  const changeTime = useCallback(async (id: string, event: NostrEvent): Promise<boolean> => {
    if (!await stop(id)) return false;
    await setTime(id, event);
    return true;
  }, [stop, setTime]);

  return { ...state, save, remove, picturesOf, setTime, changeTime, stop };
}
