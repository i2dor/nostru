import { useState, useRef, useCallback, useEffect } from 'react';
import { IconArticle, IconCalendarTime, IconChartBar, IconDeviceFloppy, IconFiles, IconGif, IconNotes, IconPlus, IconSend, IconX } from '@tabler/icons-react';
import { NDKEvent } from '@nostr-dev-kit/ndk';
import type { NostrEvent } from 'nostr-tools';
import { useNDK } from '../../core/ndk';
import { voiceOnly, highlightOf, noteOf, publishPost, signPost, type Post } from '../../core/events/publish';
import { LONGEST_POST } from '../../core/media/voice';
import { VoiceButton } from '../messages/VoiceButton';
import { EMPTY_POLL, hasAnswers, pollOf, whatIsMissing, type NewPoll } from '../../core/events/poll';
import { GET_NOSTRU, liveNow, readLive } from '../../core/events/live';
import { quoteOf, withQuote } from '../../core/events/quote';
import { getDraft, saveDraft, clearDraft } from '../../core/store/draft';
import { getSavedRelays } from '../../core/store/relays';
import { isHere, newDraftId, type Draft, type DraftPicture } from '../../core/store/drafts';
import { holdDraft, openDrafts } from '../../core/drafts/open';
import { exactTime } from '../../core/time';
import { useDrafts } from '../drafts/hooks';
import { usePostOut, useUploads } from '../drafts/uploads';
import { UploadBar } from '../drafts/UploadBar';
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
import { PollEditor } from '../polls/PollEditor';
import { QuotedPost } from './QuotedPost';
import { TimePicker } from './TimePicker';

const LONG = 1500; // letters, from which an article is offered

// What waits behind the button for a new post: something begun, or a post whose hour went by
export type WritingState = 'nothing' | 'begun' | 'missed';

interface ComposerProps {
  asked: number;                  // one more each time the user wants to write
  wish?: 'poll' | 'later';        // what for, when they came from Search
  more: boolean;                  // the plus, with polls, posts for later and the rest
  onState: (state: WritingState) => void;
  onPublished: (event: NDKEvent) => void;
  quoted?: NDKEvent | null; // another post, which this one is about
  onQuoteDone?: () => void;
  words?: string | null; // from a note to oneself
  onWordsDone?: () => void;
  draft?: Draft | null; // one that was saved before
  onDraftDone?: () => void;
  clip?: Clip | null; // picked on a web page with a right click
  onClipDone?: () => void;
}

// The box for a new post. It opens over whatever is on the screen, so that the user does not lose their place, and goes out of the
// way without losing a word: a click next to it, or on something in it that leads elsewhere, puts it aside as it is.
export function Composer({ asked, wish, more, onState, onPublished, quoted, onQuoteDone, words, onWordsDone, draft, onDraftDone, clip, onClipDone }: ComposerProps) {
  const { ndk } = useNDK();
  const { session } = useAccount();
  const { push, current } = useNav();
  const selfPubkey = (session.status === 'unlocked' || session.status === 'locked') ? session.account.pubkey : null;
  const [open, setOpen] = useState(false);
  const [aside, setAside] = useState(false); // open, but out of the way
  const [posted, setPosted] = useState<NDKEvent | null>(null); // the last one, to go and see it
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
  const [recording, setRecording] = useState(false);
  const [about, setAbout] = useState<NDKEvent | null>(null); // the post that is quoted
  const [invites, setInvites] = useState(true); // says where to get Nostru, when it is about a live that only Nostru shows
  const pictures = usePictures(selfPubkey, open);
  const { clear: clearPictures, add: addPictures, restore: restorePictures } = pictures;
  const [poll, setPoll] = useState<NewPoll | null>(null); // the text is the question then
  const [draftId, setDraftId] = useState<string | null>(null); // the saved draft that is in the box
  const [elsewhere, setElsewhere] = useState<DraftPicture[]>([]); // its pictures that only another computer has
  useEffect(() => (draftId ? holdDraft(draftId) : undefined), [draftId]);
  const [timing, setTiming] = useState(false);
  const [plus, setPlus] = useState(false);
  const drafts = useDrafts();
  const { save: keepDraft, remove: dropDraft, picturesOf } = drafts;
  const uploads = useUploads();
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const show = useCallback(() => { setOpen(true); setAside(false); setPosted(null); }, []);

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
      show();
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
      show();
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
      show();
      setTimeout(() => {
        textareaRef.current?.focus();
        textareaRef.current?.setSelectionRange(before.length, before.length);
      }, 0);
      if (!clip.picture) return;
      try {
        addPictures([await fetchPicture(clip.picture)], clip.alt);
      } catch {
        setError('The page did not give this picture to Nostru. Allow its server at the top and pick the picture again, or copy it there and paste it here.');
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
    setNotice('');
    const draft = selfPubkey ? await getDraft(selfPubkey) : '';
    setContent(draft);
    show();
    setTimeout(() => textareaRef.current?.focus(), 0);
  }, [selfPubkey, show]);

  useEffect(() => {
    if (!asked) return;
    if (wish === 'poll') setPoll(p => p ?? EMPTY_POLL);
    if (wish === 'later') setTiming(true);
    if (!open) { void handleOpen(); return; }
    show();
    setTimeout(() => textareaRef.current?.focus(), 0);
    // Only a new wish to write counts
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [asked]);

  // One that had its time, or whose video was on its way
  const tellOfPost = useRef(onPublished);
  tellOfPost.current = onPublished;
  usePostOut(useCallback((raw: NostrEvent) => {
    const event = new NDKEvent(ndk ?? undefined, raw);
    tellOfPost.current(event);
    setNotice('');
    setPosted(event);
  }, [ndk]));

  useEffect(() => { setAside(true); setPosted(null); }, [current]); // the user went somewhere from here

  const missed = drafts.scheduled.some(p => p.missed);
  const state: WritingState = missed ? 'missed' : hasDraft || open ? 'begun' : 'nothing';
  useEffect(() => { onState(state); }, [state, onState]);

  useEffect(() => {
    if (!posted) return;
    const timer = setTimeout(() => setPosted(null), 8000);
    return () => clearTimeout(timer);
  }, [posted]);

  const reset = () => {
    setContent('');
    setHasDraft(false);
    setOpen(false);
    setSource(null);
    setMoment(null);
    setMarked(null);
    setPoster(null);
    setAbout(null);
    setPoll(null);
    setDraftId(null);
    setElsewhere([]);
    setTiming(false);
    setPlus(false);
    setError('');
    clearPictures();
  };

  const forgetAutoSaved = async () => {
    if (saveTimer.current) clearTimeout(saveTimer.current);
    if (selfPubkey) await clearDraft(selfPubkey);
  };

  const inBox = (): Omit<Draft, 'pictures' | 'at'> => ({
    id: draftId ?? newDraftId(),
    text: content,
    ...(about ? { quote: about.rawEvent() as NostrEvent } : {}),
    ...(marked ? { clip: marked, asMark } : {}),
    ...(poll ? { poll } : {}),
    source,
  });
  const describedPictures = () => pictures.items.flatMap(({ picture, name, alt }) => (picture ? [{ ...picture, name, alt }] : []));
  const nothingInBox = !(asMark && marked) && !about && !content.trim() && pictures.count === 0 && !elsewhere.length && !hasAnswers(poll);

  // Into the list, with everything that belongs to it. The box is free again.
  const toDrafts = async (): Promise<boolean> => {
    if (busy || nothingInBox) return false;
    setBusy(true);
    setError('');
    try {
      await keepDraft(inBox(), describedPictures(), elsewhere);
      await forgetAutoSaved();
      reset();
      setNotice('Saved in your drafts.');
      return true;
    } catch {
      setError('Nostru could not save this draft. There may be no room left on this computer.');
      return false;
    } finally {
      setBusy(false);
    }
  };

  // What was begun waits under Drafts, and the box is empty for the next one
  const startAnother = async () => {
    if (!await toDrafts()) return;
    setNotice('');
    show();
    setTimeout(() => textareaRef.current?.focus(), 0);
  };

  const handleCancel = () => {
    if (busy) return;
    if (draftId || pictures.count > 0 || hasAnswers(poll)) {
      if (nothingInBox) { void forgetAutoSaved(); reset(); } else void toDrafts();
      return;
    }
    if (saveTimer.current) clearTimeout(saveTimer.current);
    if (selfPubkey) void saveDraft(selfPubkey, content);
    const text = content;
    reset();
    setHasDraft(!!text);
  };

  // One way out: what was begun waits behind the button for a new post
  const close = () => { if (nothingInBox) handleCancel(); else setAside(true); };

  const handleDiscard = async () => {
    await forgetAutoSaved();
    if (draftId) await dropDraft(draftId);
    reset();
  };

  useEffect(() => {
    if (!draft) return;
    onDraftDone?.();
    void (async () => {
      try {
        if (draft.id !== draftId && (await openDrafts().catch(() => new Set<string>())).has(draft.id)) {
          setNotice('This draft is open in another window of Nostru. Close it there first.');
          return;
        }
        // What is in the box now becomes a draft of its own
        const before = open ? inBox() : { id: newDraftId(), text: selfPubkey ? await getDraft(selfPubkey) : '' };
        if (before.id !== draft.id && (open ? !nothingInBox : before.text.trim())) await keepDraft(before, open ? describedPictures() : [], open ? elsewhere : []);
        await forgetAutoSaved();
        const saved = await picturesOf(draft);
        reset();
        setNotice('');
        setContent(draft.text);
        setMarked(draft.clip ?? null);
        setAsMark(!!draft.asMark);
        setPoll(draft.poll ?? null);
        setSource(draft.source ?? null);
        setAbout(draft.quote ? new NDKEvent(ndk ?? undefined, draft.quote) : null);
        restorePictures(saved);
        setDraftId(draft.id);
        setElsewhere(draft.pictures.filter(p => !isHere(p)));
        setHasDraft(true);
        show();
        if (saved.length < draft.pictures.filter(isHere).length) setError('Not all pictures of this draft are still there.');
        setTimeout(() => textareaRef.current?.focus(), 0);
      } catch {
        setNotice('Nostru could not open this draft. It is still in the list.');
      }
    })();
    // Only a draft that was just opened counts, not what is written meanwhile
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [draft]);

  // For the user alone instead. The draft goes away once the note is saved, so that a step back loses nothing.
  const toNotes = () => {
    if (!selfPubkey) return;
    const pictureFiles = pictures.items.flatMap(({ picture, name }) => (picture ? [new File([picture.bytes], name, { type: picture.type })] : []));
    push({
      view: 'conversation',
      people: [selfPubkey],
      post: about ?? undefined,
      keep: {
        content: marked && asMark ? [content.trim(), clipText(marked)].filter(Boolean).join('\n\n')
          : [content.trim(), hasAnswers(poll) && poll!.answers.filter(a => a.trim()).map(a => `- ${a.trim()}`).join('\n')].filter(Boolean).join('\n\n'),
        add: pictureFiles,
        onKept: () => { void handleDiscard(); },
      },
    });
  };

  // Nothing but words can go along. They are saved as an article as soon as it opens.
  const canBeArticle = !about && !marked && !poll && pictures.count === 0;
  const toArticle = () => {
    const words = content.trim();
    push({ view: 'write-article', text: words || undefined });
    if (words) void handleDiscard();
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
      setError('The page did not give this picture to Nostru. If you allow its server at the top, try again.');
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

  const passage = asMark && marked?.text ? { text: marked.text, page: pageAddress(marked.page) ?? marked.page, context: marked.context } : null;
  const aboutLive = about && !passage ? readLive(about) : null;
  const forNostru = !!aboutLive?.direct;
  const ownLive = aboutLive?.status === 'live' && aboutLive.host === selfPubkey ? aboutLive : null; // the post says so by itself
  const empty = !passage && !ownLive && !content.trim() && pictures.count === 0;
  const asPoll = passage ? null : poll;
  const missing = asPoll ? whatIsMissing(content, asPoll) : '';
  const canPost = !!ndk && !empty && !missing && pictures.ready && !busy && !fetching && !recording;
  const voiceAlone = pictures.onlyVoice && !content.trim() && !about && !passage && !asPoll && !elsewhere.length;

  // Sends the pictures to their servers, and puts everything together
  const makePost = async (at = Math.floor(Date.now() / 1000), uploaded?: Awaited<ReturnType<typeof pictures.upload>>): Promise<{ post: Post; failed: string[] }> => {
    const quote = about && quoteOf(about);
    uploaded ??= await pictures.upload();
    if (voiceAlone) return { failed: uploaded.failed, post: voiceOnly(uploaded.urls[0], uploaded.tags) };
    const words = ownLive ? [content.trim(), liveNow(ownLive.title)].filter(Boolean).join('\n\n') : content;
    const text = withPictures(words, uploaded.urls, uploaded.descriptions, passage ? null : source);
    const quoting = quote && !passage ? withQuote(text, quote) : text;
    const whole = invites && forNostru && !passage ? `${quoting}\n\n${GET_NOSTRU}` : quoting;
    const tags = passage ? uploaded.tags : [...(quote?.tags ?? []), ...uploaded.tags];
    const post = passage ? highlightOf(passage, whole, tags)
      : asPoll ? pollOf(whole, asPoll, (await getSavedRelays(selfPubkey)).filter(r => r.write).map(r => r.url), at, tags)
      : noteOf(whole, tags);
    return { failed: uploaded.failed, post };
  };

  // A video takes its time, so the post waits for it in the background, and the box is free again at once
  const postWithVideo = async (at?: number) => {
    setError('');
    setNotice('');
    setBusy(true);
    try {
      const plan = await pictures.plan();
      const { post } = await makePost(at, plan);
      const saved = inBox();
      setDraftId(saved.id); // so that a second try does not make a second one
      const kept = (await keepDraft(saved, describedPictures(), elsewhere)).filter(isHere);
      await uploads.begin(saved.id, post, plan.files, plan.servers, plan.until, kept, at);
      await forgetAutoSaved();
      reset();
      if (at) setNotice(`This post goes out on ${exactTime(at)}, once its video is there.`);
    } catch (e) {
      setAside(false);
      setError(e instanceof Error ? e.message : 'Nostru could not send this video.');
    } finally {
      setBusy(false);
    }
  };

  const handlePost = async () => {
    if (!ndk || !canPost) return;
    if (pictures.hasVideo && selfPubkey) { await postWithVideo(); return; }
    setError('');
    setNotice('');
    setBusy(true);
    try {
      const { post, failed } = await makePost();
      const event = await publishPost(ndk, post);
      if (passage && selfPubkey && await getPageComments()) await keepOnPages(selfPubkey, [event.rawEvent() as NostrEvent]).catch(() => { /* found at the next look */ });
      if (failed.length) setNotice(`Posted. Not every server has the ${pictures.onlyVoice ? 'recording' : 'pictures'}: ${failed.join(', ')}.`);
      onPublished(event);
      setPosted(event);
      await forgetAutoSaved();
      if (draftId) await dropDraft(draftId).catch(() => { /* it stays in the list, where one sees it */ });
      reset();
    } catch (e) {
      setAside(false);
      setError(e instanceof Error ? e.message : 'Failed to publish');
    } finally {
      setBusy(false);
    }
  };

  // Signed now, with the date of then, so that it can go out while the account is locked
  const postLater = async (at: number) => {
    if (!ndk || !canPost) return;
    if (pictures.hasVideo && selfPubkey) { await postWithVideo(at); return; }
    setError('');
    setNotice('');
    setBusy(true);
    try {
      const { post, failed } = await makePost(at);
      const event = await signPost(ndk, post, at);
      const saved = inBox();
      setDraftId(saved.id); // so that a second try does not make a second one
      await keepDraft(saved, describedPictures(), elsewhere);
      await drafts.setTime(saved.id, event.rawEvent() as NostrEvent);
      await forgetAutoSaved();
      reset();
      setNotice(`This post goes out on ${exactTime(at)}. You find it under Drafts.${failed.length ? ` Not every server has the ${pictures.onlyVoice ? 'recording' : 'pictures'}: ${failed.join(', ')}.` : ''}`);
    } catch (e) {
      setAside(false);
      setError(e instanceof Error ? e.message : 'Nostru could not keep this post for later.');
    } finally {
      setBusy(false);
    }
  };

  const extra = (Icon: typeof IconGif, label: string, what: () => void, off = false) => (
    <button key={label} type="button" disabled={off || busy || fetching} onClick={() => { setPlus(false); what(); }}
      className="flex items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-left text-xs transition-colors hover:bg-zinc-100 disabled:opacity-40 dark:hover:bg-zinc-800">
      <Icon size={16} className="shrink-0 text-zinc-400" /> {label}
    </button>
  );

  const box = 'pointer-events-auto rounded-xl border border-zinc-200 bg-white px-3 py-2.5 text-xs shadow-lg dark:border-zinc-700 dark:bg-zinc-900';
  const onTheirWay = uploads.going.map(u => (
    <div key={u.id} role="status" className={`${box} space-y-1.5`}>
      <p className="font-medium">Your video goes up</p>
      <UploadBar part={uploads.partOf(u)} onStop={() => { void uploads.drop(u.id).then(() => setNotice('Stopped. It is among your drafts.')); }} />
      <p className="text-zinc-400">You can close Nostru: the post goes out by itself{u.at ? ` on ${exactTime(u.at)}` : ' once the video is there'}.</p>
    </div>
  ));
  const wentWrong = uploads.failed.map(u => (
    <div key={u.id} role="alert" className={`${box} flex items-start gap-2`}>
      <span className="flex-1">A post did not go out. {u.why} It is among your drafts.</span>
      <button type="button" onClick={() => { void uploads.drop(u.id); push({ view: 'drafts' }); }} className="shrink-0 font-medium text-accent hover:underline">Drafts</button>
      <button type="button" onClick={() => void uploads.drop(u.id)} aria-label="Close" className="shrink-0 text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200"><IconX size={14} /></button>
    </div>
  ));
  const waiting = drafts.drafts.filter(d => !d.scheduled).length + drafts.scheduled.length;
  const word = (notice || posted) && (
    <div role="status" className={`${box} flex items-start gap-2`}>
      <span className="flex-1">{notice || 'Posted.'}</span>
      {posted && <button type="button" onClick={() => push({ view: 'thread', event: posted })} className="shrink-0 font-medium text-accent hover:underline">See it</button>}
      <button type="button" onClick={() => { setNotice(''); setPosted(null); }} aria-label="Close" className="shrink-0 text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200"><IconX size={14} /></button>
    </div>
  );
  if (!open || aside) {
    return !word && !uploads.uploads.length ? null : (
      // A video takes minutes, and the button for a new post stays free meanwhile
      <div data-find-ignore className={`pointer-events-none fixed inset-x-4 z-[45] mx-auto max-w-sm space-y-2 ${uploads.uploads.length ? 'bottom-[5.5rem]' : 'bottom-5'}`}>{onTheirWay}{wentWrong}{word}</div>
    );
  }

  return (
    <div data-find-ignore className="fixed inset-0 z-[45] flex items-start justify-center bg-black/50 px-3 pb-3 pt-12" onMouseDown={e => { if (e.target === e.currentTarget) close(); }}>
    <div role="dialog" aria-label="New post" className="max-h-full w-full max-w-2xl space-y-2 overflow-y-auto rounded-2xl bg-white p-4 shadow-2xl dark:bg-zinc-950 dark:ring-1 dark:ring-zinc-800">
      <div className="flex items-center gap-3">
        <h2 className="flex-1 text-sm font-semibold">{draftId ? 'Draft' : 'New post'}</h2>
        {selfPubkey && !nothingInBox && !busy && (
          <button type="button" onClick={() => void startAnother()} disabled={pictures.items.some(item => !item.picture)} title="This one goes to your drafts, and you get an empty box"
            className="flex items-center gap-1 text-xs text-zinc-500 transition-colors hover:text-accent disabled:opacity-40">
            <IconPlus size={14} /> Start another
          </button>
        )}
        {waiting > 0 && (
          <button type="button" onClick={() => { setAside(true); push({ view: 'drafts' }); }} title="Drafts and posts that wait for their time"
            className={`flex items-center gap-1 text-xs transition-colors hover:text-accent ${missed ? 'text-amber-600 dark:text-amber-400' : 'text-zinc-500'}`}>
            <IconFiles size={14} /> Drafts {waiting}
          </button>
        )}
        {(hasDraft || !nothingInBox) && !busy && (
          <button type="button" onClick={() => void handleDiscard()} className="text-xs text-zinc-400 transition-colors hover:text-red-500">Discard</button>
        )}
        <button type="button" onClick={close} aria-label="Close" title="Close. What you wrote stays." className="text-zinc-400 transition-colors hover:text-zinc-700 dark:hover:text-zinc-200"><IconX size={17} /></button>
      </div>
      <textarea
        ref={textareaRef}
        value={content}
        onChange={e => handleContentChange(e.target.value)}
        onKeyDown={e => {
          if (e.key === 'Escape') close();
          if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') void handlePost();
        }}
        {...takesPictures(pictures.add, true)}
        placeholder={asMark && marked ? 'Say something about it, or leave this empty' : asPoll ? 'Ask your question' : ownLive ? 'What is new? A guest, another topic... You can also leave this empty.' : about ? 'Say something about this post' : "What's on your mind?"}
        rows={6}
        className="w-full text-sm bg-transparent outline-none resize-none placeholder:text-zinc-400 leading-relaxed"
      />
      {ownLive && <p className="text-sm text-zinc-500" title="Nostru adds this line under your words">{liveNow(ownLive.title)}</p>}
      {about && <QuotedPost event={about} onRemove={() => setAbout(null)} />}
      {forNostru && (
        <label className="flex items-start gap-2 text-xs text-zinc-500 dark:text-zinc-400">
          <input type="checkbox" checked={invites} onChange={e => setInvites(e.target.checked)} disabled={busy} className="mt-0.5 shrink-0 accent-accent" />
          <span>Tell those without Nostru where to get it <span className="block text-zinc-400">In other apps the post ends with: {GET_NOSTRU}</span></span>
        </label>
      )}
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
      <PictureTray pictures={pictures} busy={busy} later={!!selfPubkey} />
      {voiceAlone && <p className="text-xs leading-relaxed text-zinc-400">It goes out as a voice post, which not every app shows yet. Write something with it, and it is an ordinary post with your voice under it.</p>}
      {elsewhere.length > 0 && (
        <p className="text-xs text-amber-600 dark:text-amber-400">
          {elsewhere.length === 1 ? 'A picture of this draft is' : `${elsewhere.length} pictures of this draft are`} on your other computer. Open the draft there to post {elsewhere.length === 1 ? 'it' : 'them'}, or add {elsewhere.length === 1 ? 'it' : 'them'} here again.{' '}
          <button type="button" onClick={() => setElsewhere([])} disabled={busy} className="text-accent hover:underline">Leave {elsewhere.length === 1 ? 'it' : 'them'} out</button>
        </p>
      )}
      {asPoll && <PollEditor poll={asPoll} onChange={setPoll} onRemove={() => setPoll(null)} missing={missing} busy={busy} />}
      {more && selfPubkey && canBeArticle && content.length > LONG && (
        <p className="text-xs text-zinc-500 dark:text-zinc-400">
          A long text is easier to read as an article, with headings and pictures.{' '}
          <button type="button" onClick={toArticle} disabled={busy} className="text-accent hover:underline">Make it an article</button>
        </p>
      )}
      {error && <p className="text-xs text-red-500">{error}</p>}
      {timing && (
        <div className="p-2.5 rounded-lg border border-zinc-200 dark:border-zinc-700 space-y-1.5">
          <p className="text-xs font-medium">Post it later</p>
          <TimePicker onPick={at => void postLater(at)} onCancel={() => setTiming(false)} busy={!canPost} />
          <p className="text-xs text-zinc-400 leading-relaxed">
            Chrome has to be running then. If it is closed, the post goes out when you open Chrome again, within a day.
            {pictures.count > 0 && ' Pictures and videos go to their servers now, where someone with the address could see them.'}
          </p>
        </div>
      )}
      <WithExtras onGif={gif => void addGif(gif)} onEmoji={emoji => putIn(textareaRef.current, content, emoji, handleContentChange)} disabled={busy || fetching} gifApart={more}>
        {(extras, openGifs) => (<>
          {more && plus && (
            <div role="group" aria-label="More for this post" className="grid gap-0.5 rounded-xl border border-zinc-200 p-1 dark:border-zinc-700 sm:grid-cols-2">
              {extra(IconGif, 'Add a GIF', openGifs)}
              {!passage && !poll && extra(IconChartBar, 'Make it a poll', () => setPoll(EMPTY_POLL))}
              {selfPubkey && canBeArticle && extra(IconArticle, content.trim() ? 'Make it an article' : 'Write an article', toArticle)}
              {selfPubkey && extra(IconCalendarTime, 'Post it later', () => setTiming(true))}
              {selfPubkey && extra(IconDeviceFloppy, 'Save as a draft', () => void toDrafts(), nothingInBox || pictures.items.some(item => !item.picture))}
              {selfPubkey && extra(IconNotes, 'Save to your notes instead', toNotes, empty)}
            </div>
          )}
          <div className="flex flex-wrap items-center justify-between gap-y-2">
            <div className="flex items-center gap-3">
              <AttachButton pictures={pictures} disabled={busy} />
              <VoiceButton onVoice={file => pictures.add([file])} onRecording={setRecording} disabled={busy || pictures.hasVoice} longest={LONGEST_POST} />
              {extras}
              {more && (
                <button type="button" onClick={() => setPlus(p => !p)} disabled={busy} aria-expanded={plus} aria-label="More for this post" title="GIF, poll, article, post it later, draft, notes"
                  className={`rounded-md p-0.5 transition-colors ${plus ? 'bg-accent/10 text-accent' : 'text-zinc-400 hover:text-accent'}`}>
                  <IconPlus size={18} />
                </button>
              )}
              {content.length > 400 && <span className={`text-xs ${content.length > 480 ? 'text-red-400' : 'text-zinc-400'}`}>{content.length}</span>}
            </div>
            <div className="flex items-center gap-2 ml-auto">
              <button
                onClick={() => void handlePost()}
                disabled={!canPost}
                className="flex items-center gap-1.5 px-3 py-1.5 text-xs bg-accent text-white rounded-lg hover:bg-accent/90 disabled:opacity-50 transition-colors font-medium"
              >
                <IconSend size={13} />
                {busy ? (pictures.hasVideo ? 'Preparing...' : 'Posting...') : 'Post'}
              </button>
            </div>
          </div>
        </>)}
      </WithExtras>
    </div>
    </div>
  );
}
