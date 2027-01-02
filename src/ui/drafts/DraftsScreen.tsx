import { useEffect, useState, type ReactNode } from 'react';
import { IconBlockquote, IconCalendarTime } from '@tabler/icons-react';
import { useNDK } from '../../core/ndk';
import { publishPost, signPost } from '../../core/events/publish';
import { hasAnswers, movedTo } from '../../core/events/poll';
import { isHere, type Draft } from '../../core/store/drafts';
import type { Scheduled } from '../../core/store/scheduled';
import { withoutMarks } from '../../core/text/simple';
import { exactTime, relativeTime } from '../../core/time';
import type { NostrEvent } from 'nostr-tools';
import { useOpenDraft } from '../context/QuoteContext';
import { TimePicker } from '../components/TimePicker';
import { useArticles } from '../articles/hooks';
import { useNav } from '../context/NavContext';
import { addressOf, isVideo } from '../../core/media/prepareVideo';
import { useDrafts, type DescribedPicture } from './hooks';
import { useUploads } from './uploads';
import { UploadBar } from './UploadBar';
import { useSharedDrafts } from './ShareDrafts';
import { Switch } from '../components/Switch';
import { Box } from '../components/parts';

const actionClass = 'text-accent hover:underline disabled:opacity-40';

// The same drafts everywhere. Off until the user wants it, since relays then know that there are drafts, and when they change.
function Sharing({ shared }: { shared: ReturnType<typeof useSharedDrafts> }) {
  const { on, trouble, yet, large, copies, turn, forget } = shared;
  const [busy, setBusy] = useState(false);
  const [said, setSaid] = useState('');
  const work = async () => {
    setBusy(true);
    setSaid('');
    try {
      await forget();
      setSaid('Your relays were asked to delete them.');
    } catch (e) {
      setSaid(e instanceof Error ? e.message : 'That did not work. Try again.');
    } finally {
      setBusy(false);
    }
  };
  return (
    <Box className="mx-4 mt-3">
      <div className="px-3 py-2.5">
        <Switch on={on} label="Same drafts on all your computers" onChange={to => { setSaid(''); void turn(to); }}>
          Encrypted copies go to your relays, and only your account opens them. Do this on each computer.
        </Switch>
      </div>
      {on && (
        <p role="status" className="px-3 py-2 text-xs text-zinc-500">
          {trouble ? <span className="text-amber-600 dark:text-amber-400">{trouble} Nostru tries again by itself.</span>
            : trouble === undefined ? 'Asking your relays...'
            : yet.length > 0 ? `${yet.length === 1 ? '1 draft is' : `${yet.length} drafts are`} on the way to your relays.`
            : 'Your relays have everything.'}
          {large.length > 0 && ` ${large.length === 1 ? '1 is' : `${large.length} are`} too long for relays, and only here.`}
        </p>
      )}
      {!on && (copies > 0 || said) && (
        <p role="status" className="px-3 py-2 text-xs text-zinc-500">
          {said || <>Your relays still have {copies === 1 ? '1 encrypted copy' : `${copies} encrypted copies`}.{' '}
            <button type="button" disabled={busy} onClick={() => void work()} className={actionClass}>Delete {copies === 1 ? 'it' : 'them'} there</button></>}
        </p>
      )}
    </Box>
  );
}

function Thumbnails({ draft, picturesOf }: { draft: Draft; picturesOf: (draft: Draft) => Promise<DescribedPicture[]> }) {
  const [urls, setUrls] = useState<{ url: string; video: boolean }[]>([]);
  const { id } = draft;
  const wanted = draft.pictures.map(p => p.key).join(); // a picture that is saved again has another key
  useEffect(() => {
    if (!wanted) return;
    let made: { url: string; video: boolean }[] = [];
    let gone = false;
    picturesOf(draft).then(found => {
      if (gone) return;
      made = found.map(picture => ({ url: addressOf(picture), video: isVideo(picture.type) }));
      setUrls(made);
    }).catch(() => { /* the draft says so when it is opened */ });
    return () => {
      gone = true;
      for (const { url } of made) URL.revokeObjectURL(url);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, wanted, picturesOf]);
  if (!urls.length) return null;
  return <div className="flex flex-wrap gap-1.5">{urls.map(({ url, video }) => (video
    ? <video key={url} src={`${url}#t=0.1`} muted preload="metadata" aria-label="A video" className="w-14 h-14 rounded object-cover bg-black" />
    : <img key={url} src={url} alt="" className="w-14 h-14 rounded object-cover bg-zinc-100 dark:bg-zinc-800" />))}</div>;
}

function Card({ head, text, draft, picturesOf, children }: { head: ReactNode; text: string; draft?: Draft; picturesOf: (draft: Draft) => Promise<DescribedPicture[]>; children: ReactNode }) {
  const words = draft?.asMark ? draft.clip?.text : undefined;
  const away = draft?.pictures.filter(p => !isHere(p)).length ?? 0;
  return (
    <article className="px-4 py-3 space-y-2 border-b border-zinc-100 dark:border-zinc-800">
      <div className="text-xs text-zinc-400">{head}</div>
      {words && <blockquote className="border-l-4 border-accent/60 bg-accent/10 rounded-r-lg px-3 py-1.5 text-sm break-words line-clamp-3">{words}</blockquote>}
      {text.trim() && <p className="text-sm leading-relaxed whitespace-pre-wrap break-words line-clamp-6">{text.trim()}</p>}
      {draft && !draft.asMark && hasAnswers(draft.poll) && <p className="text-xs text-zinc-500 break-words line-clamp-3">Poll: {draft.poll!.answers.filter(a => a.trim()).join(' / ')}</p>}
      {away > 0 && <p className="text-xs text-zinc-500">{away === 1 ? '1 picture is' : `${away} pictures are`} on your other computer</p>}
      {draft && <Thumbnails draft={draft} picturesOf={picturesOf} />}
      {draft?.quote && <p className="flex items-center gap-1 text-xs text-zinc-400"><IconBlockquote size={12} className="shrink-0" /> <span className="truncate">About: {draft.quote.content.slice(0, 100) || 'another post'}</span></p>}
      {children}
    </article>
  );
}

// Asks once more before something goes away for good
function Delete({ question, busy, onDelete }: { question: string; busy: boolean; onDelete: () => void }) {
  const [asking, setAsking] = useState(false);
  if (!asking) return <button type="button" disabled={busy} onClick={() => setAsking(true)} className="text-zinc-400 hover:text-red-500 disabled:opacity-40">Delete</button>;
  return (
    <span className="flex gap-3">
      <span>{question}</span>
      <button type="button" disabled={busy} onClick={onDelete} className="text-red-500 hover:underline disabled:opacity-40">Delete</button>
      <button type="button" onClick={() => setAsking(false)} className="text-zinc-400 hover:underline">Keep it</button>
    </span>
  );
}

export function DraftsScreen() {
  const { ndk } = useNDK();
  const open = useOpenDraft();
  const { drafts, scheduled, remove, picturesOf, changeTime, stop } = useDrafts();
  const uploads = useUploads();
  const { articles, remove: removeArticle } = useArticles();
  const { push } = useNav();
  const shared = useSharedDrafts();
  const onlyHere = (id: string) => (shared.on && shared.large.includes(id) ? '. Only on this computer' : '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [timing, setTiming] = useState<string | null>(null);
  const waiting = drafts.filter(d => !d.scheduled && !uploads.going.some(u => u.id === d.id) && !scheduled.some(s => s.id === d.id));

  const work = async (what: () => Promise<boolean | void>) => {
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      if (await what() === false) setError('This post went out a moment ago.');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'That did not work. Try again.');
    } finally {
      setBusy(false);
    }
  };

  const postNow = async ({ id, event }: Scheduled) => {
    if (!ndk) return;
    if (!await stop(id)) return false;
    try {
      await publishPost(ndk, movedTo(event, Math.floor(Date.now() / 1000))); // signed again, with the time of now
    } catch {
      throw new Error('No relay took the post. It is among your drafts now.');
    }
    await remove(id);
  };

  const moveTo = async ({ id, event }: Scheduled, at: number) => {
    if (!ndk) return;
    const again = await signPost(ndk, movedTo(event, at), at);
    setTiming(null);
    return changeTime(id, again.rawEvent() as NostrEvent);
  };

  return (
    <div className="h-full overflow-y-auto">
      {error && <p role="alert" className="px-4 py-2 text-xs text-red-500 border-b border-zinc-100 dark:border-zinc-800">{error}</p>}
      <Sharing shared={shared} />
      {uploads.going.length > 0 && <h2 className="px-4 pt-3 pb-1 text-sm font-medium">Waiting for their video</h2>}
      {uploads.going.map(upload => {
        const draft = drafts.find(d => d.id === upload.id);
        return (
          <Card key={upload.id} draft={draft} text={draft?.text ?? ''} picturesOf={picturesOf} head={upload.at ? `Then it goes out on ${exactTime(upload.at)}` : 'Then it goes out by itself, also with Nostru closed'}>
            <UploadBar part={uploads.partOf(upload)} onStop={() => void work(() => uploads.drop(upload.id))} />
          </Card>
        );
      })}
      <h2 className="px-4 pt-3 pb-1 text-sm font-medium">Waiting for their time</h2>
      {scheduled.length === 0 && <p className="px-4 pb-3 text-xs text-zinc-400 border-b border-zinc-100 dark:border-zinc-800">Nothing yet. In a new post, press the calendar to choose a day and an hour.</p>}
      {scheduled.map(post => {
        const { id, event, tries, missed } = post;
        const draft = drafts.find(d => d.id === id);
        return (
          <Card key={id} draft={draft} text={draft?.text ?? event.content} picturesOf={picturesOf} head={(
            <span className={`inline-flex items-center gap-1 ${missed || tries ? 'text-amber-600 dark:text-amber-400' : 'text-accent dark:text-accent-light'}`}>
              <IconCalendarTime size={13} className="shrink-0" />
              {exactTime(event.created_at)}{missed ? '. Chrome was closed, so it did not go out.' : tries ? '. No relay took it yet, Nostru tries again.' : ''}
            </span>
          )}>
            {timing === id
              ? <TimePicker busy={busy} onPick={at => void work(() => moveTo(post, at))} onCancel={() => setTiming(null)} />
              : (
                <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs">
                  <button type="button" disabled={busy || !ndk} onClick={() => setTiming(id)} className={actionClass}>Change the time</button>
                  <button type="button" disabled={busy || !ndk} onClick={() => void work(() => postNow(post))} className={actionClass}>Post now</button>
                  {draft && open && (
                    <button type="button" disabled={busy} onClick={() => void work(async () => {
                      if (!await stop(id)) return false;
                      open({ ...draft, scheduled: false });
                    })} className={actionClass}>Edit</button>
                  )}
                  <Delete question="Delete this post?" busy={busy} onDelete={() => void work(async () => {
                    if (!await stop(id)) return false;
                    await remove(id);
                  })} />
                </div>
              )}
          </Card>
        );
      })}

      <h2 className="px-4 pt-3 pb-1 text-sm font-medium">Drafts</h2>
      {waiting.length === 0 && <p className="px-4 pb-3 text-xs text-zinc-400">Nothing yet. In a new post, press the disk to keep it here.</p>}
      {waiting.map(draft => (
        <Card key={draft.id} draft={draft} text={draft.text} picturesOf={picturesOf} head={<span title={exactTime(draft.at)}>Saved {relativeTime(draft.at)}{onlyHere(draft.id)}</span>}>
          <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs">
            {open && <button type="button" disabled={busy} onClick={() => open(draft)} className={actionClass}>Open</button>}
            <Delete question="Delete this draft?" busy={busy} onDelete={() => void work(() => remove(draft.id))} />
          </div>
        </Card>
      ))}
      <div className="flex items-baseline justify-between gap-3 px-4 pb-1 pt-3">
        <h2 className="text-sm font-medium">Articles</h2>
        <button type="button" onClick={() => push({ view: 'write-article' })} className="text-xs text-accent hover:underline">Write an article</button>
      </div>
      {articles.length === 0 && <p className="px-4 pb-3 text-xs text-zinc-400">Nothing yet. What you write is saved here by itself.</p>}
      {articles.map(article => (
        <article key={article.id} className="space-y-1.5 border-b border-zinc-100 px-4 py-3 dark:border-zinc-800">
          <p title={exactTime(article.at)} className="text-xs text-zinc-400">Saved {relativeTime(article.at)}{article.of && ', changes to a published article'}{onlyHere(article.id)}</p>
          <h3 className="break-words text-sm font-semibold">{article.title.trim() || 'Untitled'}</h3>
          <p className="line-clamp-2 break-words text-xs text-zinc-500 dark:text-zinc-400">{article.summary.trim() || withoutMarks(article.text.slice(0, 400))}</p>
          <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs">
            <button type="button" disabled={busy} onClick={() => push({ view: 'write-article', draft: article })} className={actionClass}>Open</button>
            <Delete question={article.of ? 'Forget these changes?' : 'Delete this draft?'} busy={busy} onDelete={() => void work(() => removeArticle(article.id))} />
          </div>
        </article>
      ))}
      <p className="px-4 py-3 text-xs text-zinc-400 leading-relaxed">
        {shared.on
          ? 'Pictures stay on the computer where you added them. So does a post that waits for its time: it is signed and ready,'
          : 'Drafts stay on this computer, encrypted. A post that waits for its time is signed and ready,'} but no relay has it yet. Chrome has to be running for it to go out.
      </p>
    </div>
  );
}
