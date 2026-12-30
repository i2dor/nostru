import { useState, useRef, useCallback, useEffect } from 'react';
import { IconNotes, IconSend, IconX } from '@tabler/icons-react';
import type { NDKEvent } from '@nostr-dev-kit/ndk';
import type { NostrEvent } from 'nostr-tools';
import { useNDK } from '../../core/ndk';
import { publishHighlight, publishNote } from '../../core/events/publish';
import { quoteOf, withQuote } from '../../core/events/quote';
import { getDraft, saveDraft, clearDraft } from '../../core/store/draft';
import { clipText, fetchPicture, hasSource, sourceOf, swapLine, withoutQuote, withSource, type Clip } from '../../core/clip/clip';
import { clock, startingAt } from '../../core/clip/video';
import { getClipMark, getClipSource, getPageComments, setClipMark, setClipSource } from '../../core/store/settings';
import { pageAddress } from '../../core/pages/address';
import { MAX_HIGHLIGHT } from '../../core/pages/highlights';
import { keepOnPages } from '../../core/pages/refresh';
import { withPictures } from '../../core/media/blossom';
import { useAccount } from '../context/AccountContext';
import { useNav } from '../context/NavContext';
import { WithExtras, putIn } from '../media/Extras';
import { AttachButton, PictureTray } from '../media/PictureTray';
import { addGifTo, takesPictures, usePictures } from '../media/usePictures';
import { QuotedPost } from './QuotedPost';

interface ComposerProps {
  onPublished: (event: NDKEvent) => void;
  quoted?: NDKEvent | null; // another post, which this one is about
  onQuoteDone?: () => void;
  words?: string | null; // from a note to oneself
  onWordsDone?: () => void;
  clip?: Clip | null; // picked on a web page with a right click
  onClipDone?: () => void;
}

export function Composer({ onPublished, quoted, onQuoteDone, words, onWordsDone, clip, onClipDone }: ComposerProps) {
  const { ndk } = useNDK();
  const { session } = useAccount();
  const { push } = useNav();
  const selfPubkey = (session.status === 'unlocked' || session.status === 'locked') ? session.account.pubkey : null;
  const [open, setOpen] = useState(false);
  const [content, setContent] = useState('');
  const [hasDraft, setHasDraft] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [source, setSource] = useState<string | null>(null); // the page that the picture or the words come from
  const [moment, setMoment] = useState<{ video: string; seconds: number } | null>(null); // where a video may start
  const [marked, setMarked] = useState<Clip | null>(null); // words from a page, which can go out as a highlight
  const [asMark, setAsMark] = useState(false);
  const [poster, setPoster] = useState<{ address: string; title: string } | null>(null); // the picture of a video or a link
  const [posterId, setPosterId] = useState<number | null>(null); // once it is among the pictures
  const [fetching, setFetching] = useState(false);
  const [about, setAbout] = useState<NDKEvent | null>(null); // the post that is quoted
  const pictures = usePictures(selfPubkey, open);
  const { clear: clearPictures, add: addPictures } = pictures;
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (!selfPubkey) return;
    getDraft(selfPubkey).then(d => { if (d) setHasDraft(true); });
  }, [selfPubkey]);

  useEffect(() => {
    if (!quoted) return;
    onQuoteDone?.();
    void (async () => {
      if (!open && selfPubkey) setContent(await getDraft(selfPubkey)); // nothing written is lost
      setAbout(quoted);
      setMarked(null);
      setError('');
      setNotice('');
      setOpen(true);
      setTimeout(() => textareaRef.current?.focus(), 0);
    })();
    // Only a new quote counts, not what is written meanwhile
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [quoted]);

  useEffect(() => {
    if (!words) return;
    onWordsDone?.();
    void (async () => {
      const before = (open ? content : selfPubkey ? await getDraft(selfPubkey) : '').trimEnd(); // nothing written is lost
      handleContentChange(before ? `${before}\n\n${words}` : words);
      setError('');
      setNotice('');
      setOpen(true);
      setTimeout(() => textareaRef.current?.focus(), 0);
    })();
    // Only new words count, not what is written meanwhile
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [words]);

  useEffect(() => {
    if (!clip) return;
    onClipDone?.();
    void (async () => {
      const before = (open ? content : selfPubkey ? await getDraft(selfPubkey) : '').trimEnd(); // nothing written is lost
      const canMark = !!clip.text && clip.text.length <= MAX_HIGHLIGHT;
      const mark = canMark && await getClipMark();
      setMarked(canMark ? clip : null);
      setAbout(null);
      setAsMark(mark);
      setContent(mark ? before : `${before}\n\n${clipText(clip, await getClipSource())}`);
      setSource(sourceOf(clip));
      setMoment(clip.start ? { video: clip.page, seconds: clip.start } : null);
      setPoster(clip.poster ? { address: clip.poster, title: clip.title ?? '' } : null);
      setPosterId(null);
      setError('');
      setNotice('');
      setOpen(true);
      setTimeout(() => {
        textareaRef.current?.focus();
        textareaRef.current?.setSelectionRange(before.length, before.length);
      }, 0);
      if (!clip.picture) return;
      try {
        addPictures([await fetchPicture(clip.picture)], clip.alt);
      } catch {
        setError('The page did not give this picture to Nostru. Copy the picture there and paste it here.');
      }
    })();
    // Only a new clip counts, not what is written meanwhile
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [clip]);

  const scheduleAutoSave = useCallback((text: string) => {
    if (!selfPubkey) return;
    if (saveTimer.current) clearTimeout(saveTimer.current);
    saveTimer.current = setTimeout(() => {
      saveDraft(selfPubkey, text).then(() => setHasDraft(!!text));
    }, 500);
  }, [selfPubkey]);

  const handleOpen = useCallback(async () => {
    const draft = selfPubkey ? await getDraft(selfPubkey) : '';
    setContent(draft);
    setOpen(true);
    setTimeout(() => textareaRef.current?.focus(), 0);
  }, [selfPubkey]);

  const handleCancel = useCallback(() => {
    if (saveTimer.current) clearTimeout(saveTimer.current);
    if (selfPubkey) void saveDraft(selfPubkey, content);
    setHasDraft(!!content);
    setOpen(false);
    setSource(null);
    setMoment(null);
    setMarked(null);
    setPoster(null);
    setAbout(null);
    setError('');
    clearPictures();
  }, [content, selfPubkey, clearPictures]);

  const handleDiscard = useCallback(async () => {
    if (saveTimer.current) clearTimeout(saveTimer.current);
    if (selfPubkey) await clearDraft(selfPubkey);
    setContent('');
    setHasDraft(false);
    setOpen(false);
    setSource(null);
    setMoment(null);
    setMarked(null);
    setPoster(null);
    setAbout(null);
    setError('');
    clearPictures();
  }, [selfPubkey, clearPictures]);

  // For the user alone instead. The draft goes away once the note is saved, so that a step back loses nothing.
  const toNotes = () => {
    if (!selfPubkey) return;
    const pictureFiles = pictures.items.flatMap(({ picture, name }) => (picture ? [new File([picture.bytes], name, { type: picture.type })] : []));
    push({
      view: 'conversation',
      people: [selfPubkey],
      post: about ?? undefined,
      keep: {
        content: marked && asMark ? [content.trim(), clipText(marked)].filter(Boolean).join('\n\n') : content.trim(),
        add: pictureFiles,
        onKept: () => { void handleDiscard(); },
      },
    });
  };

  const handleContentChange = useCallback((text: string) => {
    setContent(text);
    scheduleAutoSave(text);
  }, [scheduleAutoSave]);

  const toggleMark = async (on: boolean) => {
    if (!marked) return;
    setAsMark(on);
    handleContentChange(on ? withoutQuote(content, marked) : `${content.trimEnd()}\n\n${clipText(marked, await getClipSource())}`);
    await setClipMark(on);
  };

  const togglePoster = async (on: boolean) => {
    if (!poster || fetching) return;
    if (!on) {
      if (posterId !== null) pictures.remove(posterId);
      setPosterId(null);
      return;
    }
    setError('');
    setFetching(true);
    try {
      const [id] = addPictures([await fetchPicture(poster.address)], poster.title);
      setPosterId(id ?? null);
    } catch {
      setPoster(null);
      setError('The page did not give this picture to Nostru.');
    } finally {
      setFetching(false);
    }
  };

  const addGif = async (gif: string) => {
    setError('');
    setFetching(true);
    await addGifTo(addPictures, gif).catch((e: Error) => setError(e.message));
    setFetching(false);
  };

  const handlePost = useCallback(async () => {
    const passage = asMark && marked?.text ? { text: marked.text, page: pageAddress(marked.page) ?? marked.page, context: marked.context } : null;
    if (!ndk || (!passage && !content.trim() && pictures.count === 0) || !pictures.ready || busy || fetching) return;
    setError('');
    setNotice('');
    setBusy(true);
    try {
      const quote = about && quoteOf(about);
      const uploaded = await pictures.upload();
      const text = withPictures(content, uploaded.urls, uploaded.descriptions, passage ? null : source);
      const event = passage
        ? await publishHighlight(ndk, passage, text, uploaded.tags)
        : await publishNote(ndk, quote ? withQuote(text, quote) : text, [...(quote?.tags ?? []), ...uploaded.tags]);
      if (passage && selfPubkey && await getPageComments()) await keepOnPages(selfPubkey, [event.rawEvent() as NostrEvent]).catch(() => { /* found at the next look */ });
      if (uploaded.failed.length) setNotice(`Posted. Not every server has the pictures: ${uploaded.failed.join(', ')}.`);
      onPublished(event);
      if (saveTimer.current) clearTimeout(saveTimer.current);
      if (selfPubkey) await clearDraft(selfPubkey);
      setContent('');
      setHasDraft(false);
      setOpen(false);
      setSource(null);
      setMoment(null);
      setMarked(null);
      setPoster(null);
      setAbout(null);
      clearPictures();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to publish');
    } finally {
      setBusy(false);
    }
  }, [ndk, content, busy, fetching, onPublished, selfPubkey, pictures, clearPictures, source, marked, asMark, about]);

  if (!open) {
    return (
      <>
      {notice && (
        <p role="status" className="flex items-start gap-2 px-4 py-2 text-xs text-amber-600 dark:text-amber-400 border-b border-zinc-100 dark:border-zinc-800">
          <span className="flex-1">{notice}</span>
          <button onClick={() => setNotice('')} aria-label="Close" className="shrink-0"><IconX size={13} /></button>
        </p>
      )}
      <button
        onClick={() => void handleOpen()}
        disabled={!ndk}
        className="w-full text-left px-4 py-2.5 text-sm border-b border-zinc-100 dark:border-zinc-800 hover:bg-zinc-50 dark:hover:bg-zinc-900/50 transition-colors disabled:cursor-not-allowed flex items-center gap-2"
      >
        <span className="text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-300 flex-1">
          What&apos;s on your mind?
        </span>
        {hasDraft && (
          <span className="text-[10px] text-accent font-medium shrink-0">Draft saved</span>
        )}
      </button>
      </>
    );
  }

  const empty = !(asMark && marked) && !content.trim() && pictures.count === 0;
  return (
    <div className="border-b border-zinc-100 dark:border-zinc-800 bg-white dark:bg-zinc-950 p-3 space-y-2 max-h-[70vh] overflow-y-auto shrink-0">
      <textarea
        ref={textareaRef}
        value={content}
        onChange={e => handleContentChange(e.target.value)}
        onKeyDown={e => {
          if (e.key === 'Escape') handleCancel();
          if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') void handlePost();
        }}
        {...takesPictures(pictures.add)}
        placeholder={asMark && marked ? 'Say something about it, or leave this empty' : about ? 'Say something about this post' : "What's on your mind?"}
        rows={4}
        className="w-full text-sm bg-transparent outline-none resize-none placeholder:text-zinc-400 leading-relaxed"
      />
      {about && <QuotedPost event={about} onRemove={() => setAbout(null)} />}
      {marked && asMark && (
        <blockquote className="border-l-4 border-accent/60 bg-accent/10 rounded-r-lg px-3 py-2 text-sm text-zinc-700 dark:text-zinc-300 break-words line-clamp-6" title={marked.page}>
          {marked.text}
        </blockquote>
      )}
      {marked && (
        <label className="flex items-center gap-2 text-xs text-zinc-500 dark:text-zinc-400">
          <input type="checkbox" checked={asMark} onChange={e => void toggleMark(e.target.checked)} disabled={busy} className="accent-accent shrink-0" />
          <span>Highlight it, so that others see it on the page</span>
        </label>
      )}
      {moment && (
        <label className="flex items-center gap-2 text-xs text-zinc-500 dark:text-zinc-400">
          <input
            type="checkbox"
            checked={hasSource(content, startingAt(moment.video, moment.seconds))}
            onChange={e => {
              const timed = startingAt(moment.video, moment.seconds);
              handleContentChange(e.target.checked ? swapLine(content, moment.video, timed) : swapLine(content, timed, moment.video));
            }}
            disabled={busy}
            className="accent-accent shrink-0"
          />
          <span>Start at {clock(moment.seconds)}</span>
        </label>
      )}
      {source && !(asMark && marked) && (
        <label className="flex items-center gap-2 text-xs text-zinc-500 dark:text-zinc-400">
          <input
            type="checkbox"
            checked={hasSource(content, source)}
            onChange={e => {
              handleContentChange(withSource(content, source, e.target.checked));
              void setClipSource(e.target.checked);
            }}
            disabled={busy}
            className="accent-accent shrink-0"
          />
          <span className="shrink-0">Name the source</span>
          <span className="truncate text-zinc-400" title={source}>{source}</span>
        </label>
      )}
      {poster && (
        <label className="flex items-center gap-2 text-xs text-zinc-500 dark:text-zinc-400">
          <input
            type="checkbox"
            checked={fetching || pictures.items.some(item => item.id === posterId)}
            onChange={e => void togglePoster(e.target.checked)}
            disabled={busy || fetching}
            className="accent-accent shrink-0"
          />
          <span>{fetching ? 'Getting the picture...' : 'Add its picture'}</span>
        </label>
      )}
      <PictureTray pictures={pictures} busy={busy} />
      {error && <p className="text-xs text-red-500">{error}</p>}
      <WithExtras onGif={gif => void addGif(gif)} onEmoji={emoji => putIn(textareaRef.current, content, emoji, handleContentChange)} disabled={busy || fetching}>
        {extras => (
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <AttachButton pictures={pictures} disabled={busy} />
              {extras}
              <span className={`text-xs ${content.length > 480 ? 'text-red-400' : 'text-zinc-400'}`}>
                {content.length}
              </span>
            </div>
            <div className="flex items-center gap-2">
              {selfPubkey && !empty && (
                <button
                  onClick={toNotes}
                  disabled={busy || fetching}
                  aria-label="Save to your notes instead"
                  title="Save to your notes instead"
                  className="text-zinc-400 hover:text-accent disabled:opacity-40 transition-colors"
                >
                  <IconNotes size={16} />
                </button>
              )}
              {hasDraft && (
                <button
                  onClick={() => void handleDiscard()}
                  className="text-xs text-zinc-400 hover:text-red-500 transition-colors px-1"
                >
                  Discard draft
                </button>
              )}
              <button
                onClick={handleCancel}
                className="flex items-center gap-1 px-2.5 py-1.5 text-xs text-zinc-500 hover:text-zinc-700 dark:hover:text-zinc-300 rounded-lg transition-colors"
              >
                <IconX size={13} /> Cancel
              </button>
              <button
                onClick={() => void handlePost()}
                disabled={busy || fetching || empty || !pictures.ready || !ndk}
                className="flex items-center gap-1.5 px-3 py-1.5 text-xs bg-accent text-white rounded-lg hover:bg-accent/90 disabled:opacity-50 transition-colors font-medium"
              >
                <IconSend size={13} />
                {busy ? 'Posting...' : 'Post'}
              </button>
            </div>
          </div>
        )}
      </WithExtras>
    </div>
  );
}
