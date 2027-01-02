import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNDK } from '../../core/ndk';
import { bytesToHex } from '../../core/keys';
import { articlesKey, dropArticle, getArticles, putArticle, type ArticleDraft } from '../../core/store/articles';
import { dropPictures, getPicture, putPicture } from '../../core/store/draftPictures';
import { isHere, type DraftPicture } from '../../core/store/drafts';
import { uploadPicture } from '../../core/media/blossom';
import { preparePicture, type Picture } from '../../core/media/prepare';
import { nextName } from '../../core/text/pictures';
import { useAccount } from '../context/AccountContext';
import { findMediaServers, useMediaServers } from '../media/usePictures';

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
  const remove = useCallback(async (id: string) => {
    await dropArticle(me, secret, id);
    await dropPictures(me, id).catch(() => { /* nobody can open them without the draft */ });
  }, [me, secret]);
  const all = useCallback(() => getArticles(me, secret), [me, secret]);
  return { articles, save, remove, all };
}

export interface HeldPicture { about: DraftPicture; picture: Picture; url: string } // url: to show it here

// The pictures of one article. They stay on this computer, encrypted, until it goes out.
export function usePicturesOf(pubkey: string, id: string, start: DraftPicture[]) {
  const { ndk } = useNDK();
  const servers = useMediaServers(pubkey, true);
  const [held, setHeld] = useState<HeldPicture[]>([]);
  const [lost, setLost] = useState<string[]>([]);
  const [away] = useState(() => start.filter(p => !isHere(p)).map(p => p.name));
  const all = useRef(start); // what a saved draft names, also while they are still being opened
  const adding = useRef(new Set<DraftPicture>()); // named already, and not saved yet
  const sent = useRef(new Map<string, string>()); // so that a second try does not send them again
  const urls = useRef<string[]>([]);

  const hold = useCallback((about: DraftPicture, picture: Picture) => {
    const url = URL.createObjectURL(new Blob([picture.bytes], { type: picture.type }));
    urls.current.push(url);
    setHeld(before => [...before, { about, picture, url }]);
  }, []);

  useEffect(() => {
    let gone = false;
    void (async () => {
      for (const about of start) {
        const bytes = isHere(about) ? await getPicture(pubkey, id, about).catch(() => null) : null;
        if (gone) return;
        if (bytes) hold(about, { ...about, bytes, type: about.type as Picture['type'] });
        else if (isHere(about)) setLost(before => [...before, about.name]);
      }
    })();
    return () => {
      gone = true;
      for (const url of urls.current) URL.revokeObjectURL(url);
      urls.current = [];
      setHeld([]);
    };
  // The article that was opened never changes here
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pubkey, id]);

  // Gives the name to put in the text
  const add = useCallback(async (file: File): Promise<string> => {
    const picture = await preparePicture(file);
    const { bytes: _, ...about } = { ...picture, name: nextName(all.current.map(p => p.name)), alt: '' };
    const kept = { ...about, key: '', nonce: '' };
    all.current = [...all.current, kept]; // its name is taken from now on
    adding.current.add(kept);
    try {
      Object.assign(kept, await putPicture(pubkey, id, picture));
    } catch (e) {
      all.current = all.current.filter(p => p !== kept);
      throw e;
    } finally {
      adding.current.delete(kept);
    }
    hold(kept, picture);
    return kept.name;
  }, [pubkey, id, hold]);

  // Sends those that are still in the article, and gives their addresses
  const send = async (names: string[], onEach: (done: number, of: number) => void): Promise<Map<string, string>> => {
    const wanted = names.filter(name => all.current.some(p => p.name === name));
    const gone = wanted.find(name => !held.some(h => h.about.name === name));
    if (gone && away.includes(gone)) throw new Error(`The picture ${gone} is on your other computer. Publish the article there, or add the picture here again.`);
    if (gone) throw new Error(`The picture ${gone} is no longer on this computer. Take it out of the text, or add it again.`);
    if (wanted.length > 0 && !ndk) throw new Error('Nostru is not connected yet. Try again in a moment.');
    const where = wanted.length > 0 ? servers ?? await findMediaServers(ndk!, pubkey) : [];
    for (const [i, name] of wanted.entries()) {
      if (sent.current.has(name)) continue;
      onEach(i + 1, wanted.length);
      sent.current.set(name, (await uploadPicture(ndk!, held.find(h => h.about.name === name)!.picture, where)).urls[0]);
    }
    return sent.current;
  };

  const here = useMemo(() => new Map(held.map(({ about, url }) => [about.name, url])), [held]);
  return { servers, here, lost, away, add, send, saved: () => all.current.filter(p => !adding.current.has(p)) };
}
