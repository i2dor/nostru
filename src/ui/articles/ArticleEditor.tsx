import { useCallback, useEffect, useRef, useState } from 'react';
import { IconChevronDown, IconEye, IconPencil, IconPhotoPlus, IconSend, IconX } from '@tabler/icons-react';
import type { NDKEvent } from '@nostr-dev-kit/ndk';
import type { NostrEvent } from 'nostr-tools';
import { useNDK } from '../../core/ndk';
import { signPost } from '../../core/events/publish';
import { articleOf, textOf } from '../../core/events/longform';
import { safeUrl } from '../../core/events/media';
import { serverName } from '../../core/media/blossom';
import { isEmptyArticle, NO_ARTICLE, type ArticleDraft, type ArticleText } from '../../core/store/articles';
import { newDraftId } from '../../core/store/drafts';
import { holdDraft, isOpenTwice } from '../../core/drafts/open';
import { countWords, putBlock } from '../../core/text/format';
import { picturesIn, pictureText, withAddresses } from '../../core/text/pictures';
import { useNav } from '../context/NavContext';
import { FormatBar, change, onFormatKey } from '../format/FormatBar';
import { takesPictures } from '../media/usePictures';
import { ArticleBody } from './ArticleBody';
import { useArticles, usePicturesOf } from './hooks';

const SAVE_MS = 800;
const WORDS_A_MINUTE = 230; // for the time it takes to read
const FIELD = 'w-full rounded border border-zinc-200 bg-transparent px-2 py-1.5 text-sm focus:outline-none focus:ring-1 focus:ring-accent dark:border-zinc-700';

export interface ArticleStart {
  draft?: ArticleDraft; // one that was begun
  event?: NDKEvent;     // one that is published
  text?: string;        // words from a post or a note
  unsure?: boolean;     // too few relays answered, so the published one may have a newer version
}

// Writing an article (NIP-23), or changing one. What is written is saved on this computer all the time.
export function ArticleEditor({ pubkey, draft, event, text, unsure }: { pubkey: string } & ArticleStart) {
  const { ndk } = useNDK();
  const { push, pop } = useNav();
  const { save, remove } = useArticles();
  const [id] = useState(() => draft?.id ?? newDraftId());
  const { servers, here, lost, away, add, send, saved: savedPictures } = usePicturesOf(pubkey, id, draft?.pictures ?? []);
  const [of] = useState(() => draft?.of ?? (event?.rawEvent() as NostrEvent | undefined));
  const [name] = useState(() => draft?.name); // from another app, which would publish it a second time under another one
  const [article, setArticle] = useState<ArticleText>(() => {
    if (!draft) return event ? textOf(event.rawEvent() as NostrEvent) : { ...NO_ARTICLE, text: text ?? '' };
    const { title, summary, image, topics, text: written } = draft;
    return { title, summary, image, topics, text: written };
  });
  const [preview, setPreview] = useState(false);
  const [more, setMore] = useState(() => !!(article.summary || article.image || article.topics));
  const [saved, setSaved] = useState(!!draft);
  const [busy, setBusy] = useState(false);
  const [preparing, setPreparing] = useState(0); // pictures that are being cleaned and saved
  const [sending, setSending] = useState(''); // which picture is on its way
  const [asking, setAsking] = useState(false);
  const [error, setError] = useState('');
  const box = useRef<HTMLTextAreaElement>(null);
  const files = useRef<HTMLInputElement>(null);
  const cover = useRef<HTMLInputElement>(null);
  const [twice, setTwice] = useState(false); // also open in another window
  useEffect(() => {
    const free = holdDraft(id);
    let gone = false;
    const look = () => { void isOpenTwice(id).then(is => { if (!gone) setTwice(is); }).catch(() => { /* nobody knows */ }); };
    const timer = setTimeout(look, 500); // once this window has said so too
    window.addEventListener('focus', look);
    return () => { gone = true; clearTimeout(timer); window.removeEventListener('focus', look); free(); };
  }, [id]);

  // --- saving by itself ---
  const waiting = useRef<ArticleText | null>(text ? article : null);
  const flush = useRef(async () => {});
  flush.current = async () => {
    const now = waiting.current;
    if (!now) return;
    waiting.current = null;
    const pictures = savedPictures();
    if (isEmptyArticle(now)) await remove(id);
    else await save({ id, ...now, ...(of ? { of } : {}), ...(name ? { name } : {}), ...(pictures.length ? { pictures } : {}) });
  };
  const keep = useCallback(() => {
    flush.current().then(() => { if (!waiting.current) setSaved(true); }).catch((e: unknown) => setError(e instanceof Error ? e.message : 'Nostru could not save this on your computer. There may be no room left.'));
  }, []);
  useEffect(() => {
    if (text) keep(); // the place that it came from forgets it
    return () => { flush.current().catch(() => { /* the last save stays */ }); };
  }, [text, keep]);
  useEffect(() => {
    if (!waiting.current) return;
    setSaved(false);
    const timer = setTimeout(keep, SAVE_MS);
    return () => clearTimeout(timer);
  }, [article, keep]);

  const set = useCallback((part: Partial<ArticleText>) => {
    setArticle(before => {
      const after = { ...before, ...part };
      waiting.current = after;
      return after;
    });
  }, []);
  const setText = useCallback((words: string) => set({ text: words }), [set]);

  // --- pictures ---
  const hold = async (file: File, then: (name: string) => void) => {
    setError('');
    setPreparing(n => n + 1);
    try {
      then(await add(file));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'The picture could not be added.');
    } finally {
      setPreparing(n => n - 1);
    }
  };
  const addPictures = async (list: File[]) => {
    for (const file of list) {
      await hold(file, name => {
        const area = box.current;
        if (area) change(area, putBlock({ text: area.value, start: area.selectionEnd, end: area.selectionEnd }, pictureText(name)), setText);
      });
    }
  };
  const pick = (then: (list: File[]) => void) => (e: React.ChangeEvent<HTMLInputElement>) => {
    const list = Array.from(e.target.files ?? []);
    e.target.value = ''; // the same file can be chosen again
    if (list.length) then(list);
  };

  // --- publishing ---
  const ready = !!ndk && !!article.title.trim() && !!article.text.trim() && !busy && preparing === 0;
  const publish = async () => {
    if (!ndk || !ready) return;
    setBusy(true);
    setError('');
    try {
      await flush.current(); // nothing is lost when this fails
      const addresses = await send(picturesIn(article), (n, all) => setSending(all === 1 ? 'Sending the picture...' : `Sending picture ${n} of ${all}...`));
      setSending('');
      const { post, at } = articleOf({ ...withAddresses(article, name => addresses.get(name)), id, of, name });
      const out = await signPost(ndk, post, at);
      await out.publish();
      waiting.current = null;
      await remove(id).catch(() => { /* it stays under Drafts, where one sees it */ });
      pop();
      push({ view: 'article', event: out });
    } catch (e) {
      setError(`The article is not out. ${e instanceof Error ? e.message : ''} It is saved on this computer.`);
      setSending('');
      setBusy(false);
    }
  };
  const discard = async () => {
    waiting.current = null;
    await remove(id).catch(() => { /* it stays under Drafts */ });
    pop();
  };

  const words = countWords(article.text);
  const picture = here.get(article.image.trim()) ?? safeUrl(article.image.trim());
  const absent = picturesIn(article).filter(name => away.includes(name));
  const waits = picturesIn(article).filter(name => here.has(name)).length;
  const tab = (on: boolean) => `flex items-center gap-1 rounded-full px-3 py-1 text-xs transition-colors ${on ? 'bg-accent text-white' : 'bg-zinc-100 text-zinc-500 hover:text-accent dark:bg-zinc-800'}`;

  return (
    <div className="flex h-full flex-col">
      <div className="flex shrink-0 flex-wrap items-center gap-2 border-b border-zinc-100 px-4 py-2 dark:border-zinc-800">
        <h2 className="text-sm font-semibold">{of ? 'Change the article' : 'New article'}</h2>
        <span role="status" className="text-xs text-zinc-400">{isEmptyArticle(article) ? '' : saved ? 'Saved on this computer' : waiting.current ? 'Saving...' : ''}</span>
        <span className="ml-auto flex gap-1.5">
          <button type="button" aria-pressed={!preview} onClick={() => setPreview(false)} className={tab(!preview)}><IconPencil size={13} /> Write</button>
          <button type="button" aria-pressed={preview} onClick={() => setPreview(true)} className={tab(preview)}><IconEye size={13} /> Preview</button>
        </span>
      </div>

      {preview && (
        <div className="min-h-0 flex-1 overflow-y-auto">
          {picture && <img src={picture} alt="" className="max-h-48 w-full object-cover" />}
          <h1 className="px-4 pt-4 text-lg font-bold leading-tight">{article.title.trim() || 'Untitled'}</h1>
          <ArticleBody content={article.text} here={here} />
        </div>
      )}
      {/* Stays where it is, with the cursor and what can be undone */}
      <div className={`min-h-0 flex-1 flex-col ${preview ? 'hidden' : 'flex'}`}>
        <div className="shrink-0 space-y-2 px-4 pt-3">
          {twice && <p role="alert" className="text-xs text-amber-600 dark:text-amber-400">This article is open in another window of Nostru too. Write in one of them only, since the last one to save wins.</p>}
          {unsure && <p className="text-xs text-amber-600 dark:text-amber-400">Too few of your relays answered. If you changed this article in another app lately, close this and try again later, or that change is lost.</p>}
          <input value={article.title} onChange={e => set({ title: e.target.value })} disabled={busy} maxLength={200} placeholder="Title" aria-label="Title" autoFocus={!article.title}
            className="w-full bg-transparent text-lg font-bold outline-none placeholder:text-zinc-400" />
          <button type="button" onClick={() => setMore(m => !m)} aria-expanded={more} className="flex items-center gap-1 text-xs text-zinc-500 hover:text-accent">
            Cover, summary and topics <IconChevronDown size={13} className={more ? 'rotate-180' : ''} />
          </button>
          {more && (
            <div className="max-h-[40vh] space-y-2 overflow-y-auto pb-1">
              <div className="flex items-center gap-2">
                {picture && <img src={picture} alt="" className="h-10 w-16 shrink-0 rounded bg-zinc-100 object-cover dark:bg-zinc-800" />}
                <input value={article.image} onChange={e => set({ image: e.target.value })} disabled={busy} placeholder="Cover: https://..." aria-label="Address of the cover" className={FIELD} />
                {article.image && <button type="button" onClick={() => set({ image: '' })} disabled={busy} aria-label="No cover" title="No cover" className="shrink-0 text-zinc-400 hover:text-red-500"><IconX size={15} /></button>}
                <input ref={cover} type="file" accept="image/*" hidden onChange={pick(([file]) => void hold(file, name => set({ image: name })))} />
                <button type="button" onClick={() => cover.current?.click()} disabled={busy || preparing > 0} className="flex shrink-0 items-center gap-1.5 rounded-full border border-zinc-300 px-3 py-1.5 text-xs font-medium text-zinc-600 transition-colors hover:border-accent hover:text-accent disabled:opacity-50 dark:border-zinc-600 dark:text-zinc-300">
                  <IconPhotoPlus size={14} /> Choose a cover
                </button>
              </div>
              <textarea value={article.summary} onChange={e => set({ summary: e.target.value })} disabled={busy} rows={2} maxLength={500} placeholder="Summary, shown under the title in lists" aria-label="Summary" className={`${FIELD} resize-none`} />
              <input value={article.topics} onChange={e => set({ topics: e.target.value })} disabled={busy} maxLength={300} placeholder="Topics, such as: bitcoin, open source" aria-label="Topics" className={FIELD} />
            </div>
          )}
          <div className="border-y border-zinc-100 py-1 dark:border-zinc-800">
            <FormatBar box={box} onText={setText} disabled={busy}>
              <input ref={files} type="file" accept="image/*" multiple hidden onChange={pick(list => void addPictures(list))} />
              <button type="button" onMouseDown={e => e.preventDefault()} onClick={() => files.current?.click()} disabled={busy || preparing > 0} aria-label="Picture" title="Picture"
                className="rounded p-1.5 text-zinc-500 transition-colors hover:bg-zinc-100 hover:text-accent disabled:opacity-40 dark:text-zinc-400 dark:hover:bg-zinc-800">
                <IconPhotoPlus size={16} />
              </button>
            </FormatBar>
          </div>
        </div>
        <textarea
          ref={box}
          value={article.text}
          onChange={e => setText(e.target.value)}
          onKeyDown={e => { onFormatKey(e, setText); }}
          {...takesPictures(list => void addPictures(list))}
          disabled={busy}
          placeholder="Write your article. Mark words and press a button above to format them."
          aria-label="Text of the article"
          className="min-h-0 flex-1 resize-none bg-transparent px-4 py-3 text-sm leading-relaxed outline-none placeholder:text-zinc-400"
        />
      </div>

      <div className="shrink-0 space-y-1.5 border-t border-zinc-100 px-4 py-2.5 dark:border-zinc-800">
        {error && <p role="alert" className="break-words text-xs text-red-500">{error}</p>}
        {(sending || preparing > 0) && <p role="status" className="text-xs text-zinc-500">{sending || 'Preparing the picture...'}</p>}
        {lost.length > 0 && <p role="alert" className="text-xs text-amber-600 dark:text-amber-400">No longer on this computer: {lost.join(', ')}. Add {lost.length === 1 ? 'it' : 'them'} again.</p>}
        {absent.length > 0 && <p role="alert" className="text-xs text-amber-600 dark:text-amber-400">On your other computer: {absent.join(', ')}. Publish the article there, or add {absent.length === 1 ? 'it' : 'them'} here again.</p>}
        {waits > 0 && <p className="text-xs text-zinc-400">{waits === 1 ? 'The picture stays' : 'Pictures stay'} on this computer until you publish.{servers ? ` Then everyone can see ${waits === 1 ? 'it' : 'them'} on ${servers.map(serverName).join(', ')}.` : ''}</p>}
        <div className="flex flex-wrap items-center gap-3 text-xs">
          <span className="text-zinc-400">{words === 1 ? '1 word' : `${words} words`}{words >= WORDS_A_MINUTE && `, ${Math.round(words / WORDS_A_MINUTE)} min to read`}</span>
          <span className="ml-auto flex items-center gap-3">
            {asking ? (
              <>
                <span>{of ? 'Forget your changes?' : 'Delete this draft?'}</span>
                <button type="button" onClick={() => void discard()} className="text-red-500 hover:underline">{of ? 'Forget them' : 'Delete'}</button>
                <button type="button" onClick={() => setAsking(false)} className="text-zinc-400 hover:underline">Keep</button>
              </>
            ) : !isEmptyArticle(article) && <button type="button" onClick={() => setAsking(true)} disabled={busy} className="text-zinc-400 transition-colors hover:text-red-500">Discard</button>}
            <button type="button" onClick={() => void publish()} disabled={!ready} title={article.title.trim() ? undefined : 'It needs a title first'}
              className="flex items-center gap-1.5 rounded-lg bg-accent px-3 py-1.5 font-medium text-white transition-colors hover:bg-accent/90 disabled:opacity-50">
              <IconSend size={13} /> {busy ? 'Publishing...' : of ? 'Publish the changes' : 'Publish'}
            </button>
          </span>
        </div>
      </div>
    </div>
  );
}
