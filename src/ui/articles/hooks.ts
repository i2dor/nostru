import { useCallback, useEffect, useState } from 'react';
import { useNDK } from '../../core/ndk';
import { bytesToHex } from '../../core/keys';
import { articlesKey, dropArticle, getArticles, putArticle, type ArticleDraft } from '../../core/store/articles';
import { uploadPicture } from '../../core/media/blossom';
import { preparePicture } from '../../core/media/prepare';
import { useAccount } from '../context/AccountContext';
import { useMediaServers } from '../media/usePictures';

// The articles that this account is still writing
export function useArticles() {
  const { session } = useAccount();
  const me = session.status === 'unlocked' ? session.account.pubkey : '';
  const secret = session.status === 'unlocked' ? bytesToHex(session.privkey ?? session.clientKey) : '';
  const [articles, setArticles] = useState<ArticleDraft[]>([]);

  useEffect(() => {
    setArticles([]);
    if (!me) return;
    let gone = false;
    const load = () => { getArticles(me, secret).then(all => { if (!gone) setArticles(all); }).catch(() => { /* shown at the next change */ }); };
    const onStored = (c: Record<string, chrome.storage.StorageChange>) => { if (articlesKey(me) in c) load(); };
    load();
    chrome.storage.local.onChanged.addListener(onStored);
    return () => { gone = true; chrome.storage.local.onChanged.removeListener(onStored); };
  }, [me, secret]);

  const save = useCallback((draft: Omit<ArticleDraft, 'at'>) => putArticle(me, secret, { ...draft, at: Math.floor(Date.now() / 1000) }), [me, secret]);
  const remove = useCallback((id: string) => dropArticle(me, secret, id), [me, secret]);
  const all = useCallback(() => getArticles(me, secret), [me, secret]);
  return { articles, save, remove, all };
}

// A picture goes to its servers as soon as it is added, since the text names its address
export function useUpload(pubkey: string) {
  const { ndk } = useNDK();
  const servers = useMediaServers(pubkey, true);
  const send = useCallback(async (file: File): Promise<string> => {
    if (!ndk || !servers) throw new Error('Try again in a moment.');
    return (await uploadPicture(ndk, await preparePicture(file), servers)).urls[0];
  }, [ndk, servers]);
  return { servers, send: ndk && servers ? send : null };
}
