import { useEffect, useRef, useState } from 'react';
import type { NDKEvent } from '@nostr-dev-kit/ndk';
import { IconClockPlay, IconHighlight, IconNotes, IconSend, IconX } from '@tabler/icons-react';
import { useNDK } from '../../core/ndk';
import { publishHighlight, publishNote, publishPageComment } from '../../core/events/publish';
import { withPictures } from '../../core/media/blossom';
import { pageKey, shortAddress } from '../../core/pages/address';
import { momentText } from '../../core/pages/moments';
import type { Chosen } from '../../core/pages/chosen';
import { postOf, withAnswered } from '../../core/pages/comments';
import { HIGHLIGHT_KIND, markOf } from '../../core/pages/highlights';
import { paint } from '../../core/pages/marks';
import { everyoneFirst } from '../../core/pages/newcomer';
import { shareNote, type Shared } from '../../core/pages/share';
import { refreshPages } from '../../core/pages/refresh';
import { treeOf } from '../../core/events/tree';
import { AnswerTree } from '../components/AnswerTree';
import { NoteCard } from '../components/NoteCard';
import { useConfiguredRelays } from '../feed/hooks';
import { WithExtras, putIn } from '../media/Extras';
import { AttachButton, PictureTray } from '../media/PictureTray';
import { addGifTo, takesPictures, usePictures } from '../media/usePictures';
import { useNav } from '../context/NavContext';
import { cutAtLinks } from '../../core/dm/notes';
import { openPanel } from '../../core/openPages';
import { exactTime, relativeTime } from '../../core/time';
import { PageAuthor } from './PageAuthor';
import { RecommendPage } from './webmarks';
import { MomentContext, useVideoOn } from './moments';
import { TalkedPages } from './TalkedPages';
import { TurnOn } from './TurnOn';
import { useChosen } from './useChosen';
import { useNotesAbout, useOpenPage, usePageComments, usePageCommentsOn, type OpenPage } from './hooks';

function Highlights({ events, answers, tabId }: { events: NDKEvent[]; answers: NDKEvent[]; tabId?: number }) {
  const [missing, setMissing] = useState('');
  if (events.length === 0) return null;
  const show = async (id: string) => {
    if (tabId === undefined) return;
    setMissing(await paint(tabId, events.map(event => markOf({ id: event.id, content: event.content, tags: event.tags })), id) ? '' : id);
  };
  return (
    <>
      {events.map(event => (
        <div key={event.id}>
          <NoteCard event={event} hidePage />
          {tabId !== undefined && (
            <p className="px-4 py-1.5 text-xs border-b border-zinc-100 dark:border-zinc-800">
              <button type="button" onClick={() => void show(event.id)} className="inline-flex items-center gap-1 text-accent hover:underline">
                <IconHighlight size={13} /> Show on the page
              </button>
              {missing === event.id && <span className="ml-2 text-zinc-400">The page no longer has these words, or does not let Nostru look.</span>}
            </p>
          )}
          <div className="ml-4 border-l-2 border-accent/40">
            <AnswerTree branches={treeOf(answers.filter(answer => postOf(answer) === event.id))} depth={1} />
          </div>
        </div>
      ))}
    </>
  );
}

// In a tab there is no page next to Nostru
function OpenPanel() {
  return (
    <div className="space-y-4 px-6 py-10 text-center text-sm text-zinc-500 dark:text-zinc-400">
      <p>Comments stand in the side panel, next to the page that they are about. Open the panel, then go to any web page. Or right-click the Nostru icon on that page and choose <strong>Comment on this page</strong>.</p>
      <button type="button" onClick={() => void openPanel()} className="rounded-lg bg-accent px-3 py-1.5 text-xs font-medium text-white transition-colors hover:bg-accent/90">
        Open the side panel
      </button>
    </div>
  );
}

export function PageView({ pubkey, narrow }: { pubkey: string; narrow: boolean }) {
  const on = usePageCommentsOn();
  if (!narrow) return <div className="h-full overflow-y-auto"><OpenPanel />{on && <TalkedPages pubkey={pubkey} />}</div>;
  if (on === null) return null;
  return on ? <Comments pubkey={pubkey} /> : <TurnOn />;
}

const AT_FIRST = 100; // comments that are drawn, the newest. Anyone can write thousands.
const SEEN_LETTERS = 300; // about what fits into five lines

function Comments({ pubkey }: { pubkey: string }) {
  const { ndk } = useNDK();
  const { push } = useNav();
  const open = useOpenPage(true);
  const [text, setText] = useState('');
  const textRef = useRef<HTMLTextAreaElement>(null);
  const [held, setHeld] = useState<OpenPage | null>(null); // the page that the comment was started on
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [share, setShare] = useState(false); // chosen for each comment, never kept
  const [invite, setInvite] = useState(false);
  const [unsent, setUnsent] = useState<Shared | null>(null); // the note that did not go out after its comment
  const [wished, setWished] = useState<boolean | null>(null); // null until the user chooses whose comments to see
  const [asked, setAsked] = useState('');
  const [most, setMost] = useState(AT_FIRST);
  const pictures = usePictures(pubkey, false);
  const writing = text.trim() !== '' || pictures.items.length > 0;
  const page = writing && held ? held : open;
  const { near, others, asking, askRelays, add } = usePageComments(pubkey, page?.address ?? null, true);
  const mine = useNotesAbout(pubkey, page?.address ?? null);
  const alone = everyoneFirst(near, others, pubkey);
  const showOthers = wished ?? alone;
  const here = !!page && open?.address === page.address;
  const video = useVideoOn(here ? open?.tabId : undefined, page?.address);
  // Words that are marked on the page come along by themselves, unless the user is writing already
  const chosen = useChosen(here ? open?.tabId : undefined, page?.address);
  const [quote, setQuote] = useState<Chosen | null>(null);
  const [leftOut, setLeftOut] = useState(''); // words that the user does not want, or that are out already
  useEffect(() => {
    if (!writing && !busy) setQuote(chosen && chosen.text !== leftOut ? chosen : null);
    if (!chosen) setLeftOut('');
  }, [chosen, writing, busy, leftOut]);
  const other = writing && chosen && chosen.text !== quote?.text && chosen.text !== leftOut ? chosen : null; // marked while writing
  const relays = useConfiguredRelays()?.join(' ') ?? '';
  // Whoever opens this wants the newest too. The question is the same as always: what is new on all pages.
  useEffect(() => { if (relays) void refreshPages(pubkey, relays.split(' '), 30_000).catch(() => { /* what is there stays */ }); }, [pubkey, relays, page?.address]);

  if (!page) {
    return (
      <div className="h-full overflow-y-auto">
        <p className="px-4 py-10 text-center text-sm text-zinc-400">Open a web page next to Nostru to see what people say about it.</p>
        <TalkedPages pubkey={pubkey} />
      </div>
    );
  }

  const hold = () => { if (!writing) setHeld(page); };
  const addMoment = async () => {
    const at = await video.read();
    if (at === null) { setError('The video does not say where it is. Wait until it plays, and try again.'); return; }
    hold();
    setError('');
    const caret = textRef.current?.selectionStart ?? text.length;
    putIn(textRef.current, text, momentText(at, text.slice(0, caret)), setText);
    textRef.current?.focus();
  };
  const sendNote = async (note: Shared) => {
    if (!ndk) return;
    try {
      await publishNote(ndk, note.content, note.tags);
      setUnsent(null);
    } catch {
      setUnsent(note);
    }
  };
  const publish = async () => {
    if (!ndk || busy || (!writing && !quote) || !pictures.ready) return;
    setBusy(true);
    setError('');
    try {
      const uploaded = await pictures.upload();
      const words = withPictures(text, uploaded.urls, uploaded.descriptions);
      if (quote) {
        const event = await publishHighlight(ndk, { text: quote.text, page: page.address, context: quote.context }, words, uploaded.tags);
        add(event);
        if (here && open?.tabId !== undefined) void paint(open.tabId, [...highlights.map(markOf), markOf(event)], event.id);
      } else {
        add(await publishPageComment(ndk, page.address, words, uploaded.tags));
      }
      const note = share ? shareNote(page.address, quote ? [`"${quote.text}"`, text.trim()].filter(Boolean).join('\n\n') : text, uploaded, invite) : null;
      if (quote) { setLeftOut(quote.text); setQuote(null); }
      setText('');
      pictures.clear();
      setShare(false);
      setInvite(false);
      setUnsent(null);
      if (uploaded.failed.length) setError(`Posted. Not every server has the pictures: ${uploaded.failed.join(', ')}.`);
      if (note) await sendNote(note);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not publish the comment');
    } finally {
      setBusy(false);
    }
  };

  const total = near.length + others.length;
  const all = showOthers ? [...near, ...others] : withAnswered(near, others);
  const shown = all.length > most ? [...all].sort((a, b) => (b.created_at ?? 0) - (a.created_at ?? 0)).slice(0, most) : all;
  const highlights = shown.filter(event => event.kind === HIGHLIGHT_KIND);
  const underHighlights = shown.filter(event => highlights.some(highlight => highlight.id === postOf(event)));
  return (
    <div className="h-full overflow-y-auto">
      <div className="px-4 py-3 border-b border-zinc-100 dark:border-zinc-800">
        <p className="text-sm font-medium break-words">{page.title || shortAddress(page.address)}</p>
        <p className="text-xs text-zinc-400 break-all">{page.address}</p>
        {writing && held && open && open.address !== held.address && (
          <p className="mt-1 text-xs text-amber-600 dark:text-amber-400">You are on another page now. Your comment stays with this one.</p>
        )}
        <PageAuthor key={page.address} me={pubkey} page={page} />
        <p className="mt-1.5 text-xs text-zinc-400">
          <button type="button" onClick={() => push({ view: 'conversation', people: [pubkey], keep: { content: [page.title, page.address].filter(Boolean).join('\n') } })}
            className="inline-flex items-center gap-1 hover:text-accent hover:underline">
            <IconNotes size={13} /> Save this page to your notes
          </button>
        </p>
        <RecommendPage key={`recommend ${page.address}`} pubkey={pubkey} address={page.address} title={page.title} />
        {mine.length > 0 && (
          <div className="mt-2 rounded-lg border border-zinc-200 dark:border-zinc-700 px-3 py-2 text-xs">
            <p className="flex justify-between gap-2 text-zinc-400">
              <span>Your notes about this page, only for you</span>
              <button type="button" onClick={() => push({ view: 'conversation', people: [pubkey] })} className="shrink-0 text-accent hover:underline">All notes</button>
            </p>
            {mine.map(({ message, label }) => (
              <p key={message.id} className="private mt-1.5 whitespace-pre-wrap break-words line-clamp-4">
                <span title={exactTime(message.timestamp)} className="text-zinc-400">{relativeTime(message.timestamp)}{label && `, ${label}`}: </span>
                {cutAtLinks(message.content).map((piece, i) => (i % 2 ? shortAddress(piece) : piece))}
              </p>
            ))}
          </div>
        )}
      </div>

      <div className="border-b border-zinc-100 dark:border-zinc-800 p-3 space-y-2 bg-zinc-50 dark:bg-zinc-900/50">
        {quote && (
          <div className="flex items-start gap-2">
            <blockquote className="min-w-0 flex-1 whitespace-pre-line break-words rounded-r-lg border-l-4 border-accent/60 bg-accent/10 px-3 py-2 text-sm text-zinc-700 max-h-32 overflow-y-auto dark:text-zinc-300">{quote.text}</blockquote>
            <button type="button" onClick={() => { setLeftOut(quote.text); setQuote(null); }} disabled={busy} aria-label="Leave out the marked words" title="Leave out the marked words" className="shrink-0 pt-1 text-zinc-400 hover:text-red-500 disabled:opacity-40"><IconX size={14} /></button>
          </div>
        )}
        {quote && quote.text.length > SEEN_LETTERS && <p className="text-xs text-zinc-400">{quote.text.length.toLocaleString()} letters are marked. Scroll to see all of them.</p>}
        {other && (
          <button type="button" onClick={() => setQuote(other)} disabled={busy} className="flex w-full items-center gap-1.5 text-left text-xs text-accent hover:underline">
            <IconHighlight size={13} className="shrink-0" /> <span className="truncate">{quote ? 'Take these words instead' : 'Highlight what you marked'}: {other.text.replace(/\s+/g, ' ')}</span>
          </button>
        )}
        <textarea
          {...takesPictures(files => { hold(); pictures.add(files); }, true)}
          ref={textRef}
          value={text}
          onChange={e => { hold(); setText(e.target.value); }}
          onKeyDown={e => { if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') void publish(); }}
          placeholder={quote ? 'Say something about it, or leave this empty' : 'Say something about this page. Or mark words on it, and they come here.'}
          rows={3}
          className="w-full text-sm bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-700 rounded-lg px-3 py-2 outline-none resize-none placeholder:text-zinc-400 leading-relaxed"
        />
        <PictureTray pictures={pictures} busy={busy} />
        {error && <p role="alert" className="text-xs text-red-500">{error}</p>}
        {unsent && (
          <p role="alert" className="text-xs text-red-500">
            It is posted, but the note is not.{' '}
            <button
              type="button"
              disabled={busy}
              onClick={() => { setBusy(true); void sendNote(unsent).finally(() => setBusy(false)); }}
              className="underline disabled:opacity-50"
            >
              Try again
            </button>
          </p>
        )}
        <label className="flex items-center gap-2 text-xs text-zinc-500 dark:text-zinc-400">
          <input type="checkbox" checked={share} onChange={e => setShare(e.target.checked)} disabled={busy} className="accent-accent shrink-0" />
          <span>Share as a note too, for the people who follow you</span>
        </label>
        {share && (
          <label className="flex items-center gap-2 pl-5 text-xs text-zinc-500 dark:text-zinc-400">
            <input type="checkbox" checked={invite} onChange={e => setInvite(e.target.checked)} disabled={busy} className="accent-accent shrink-0" />
            <span>Add a line that tells them about Nostru</span>
          </label>
        )}
        <WithExtras onGif={gif => { hold(); setError(''); void addGifTo(pictures.add, gif).catch((e: Error) => setError(e.message)); }}
          onEmoji={emoji => { hold(); putIn(textRef.current, text, emoji, setText); }} disabled={busy}>
          {extras => (
            <div className="flex items-center justify-between gap-3" onClickCapture={hold}>
              <AttachButton pictures={pictures} disabled={busy} />
              {extras}
              {video.has && (
                <button type="button" onClick={() => void addMoment()} disabled={busy} aria-label="Add the moment of the video" title="Add the moment of the video" className="text-zinc-400 transition-colors hover:text-accent disabled:opacity-40">
                  <IconClockPlay size={17} />
                </button>
              )}
              <span className="flex-1 text-xs text-zinc-400">{quote ? 'Everyone can see the marked words with those around them, what you say, and the address above.' : 'Everyone can see your comment and the address above.'}</span>
              <button
                type="button"
                onClick={() => void publish()}
                disabled={busy || (!writing && !quote) || !pictures.ready || !ndk}
                className="flex items-center gap-1.5 px-3 py-1.5 text-xs bg-accent text-white rounded-lg hover:bg-accent/90 disabled:opacity-50 transition-colors font-medium shrink-0"
              >
                {quote ? <IconHighlight size={13} /> : <IconSend size={13} />}
                {busy ? 'Posting...' : quote ? 'Highlight' : 'Comment'}
              </button>
            </div>
          )}
        </WithExtras>
      </div>

      {alone && showOthers && (
        <p className="px-4 py-2 text-xs text-zinc-500 border-b border-zinc-100 dark:border-zinc-800 dark:text-zinc-400">
          Nobody from your network wrote here yet, so you see everyone. Follow people, and theirs come first.
        </p>
      )}
      <MomentContext.Provider value={video.show}>
      <Highlights events={highlights} answers={underHighlights} tabId={here ? open?.tabId : undefined} />
      <AnswerTree branches={treeOf(shown.filter(event => event.kind !== HIGHLIGHT_KIND && !underHighlights.includes(event)))} />
      </MomentContext.Provider>

      <div className="px-4 py-4 space-y-2 text-xs text-zinc-400 text-center">
        {near.length === 0 && !showOthers && <p>{others.length > 0 ? 'Nobody from your network commented here or highlighted anything lately.' : 'No comments here yet. Yours can be the first.'}</p>}
        {all.length > most && <p><button type="button" onClick={() => setMost(n => n + AT_FIRST)} className="text-accent hover:underline">Show more: {all.length - most} are older</button></p>}
        {others.length > 0 && (
          <button type="button" onClick={() => setWished(!showOthers)} className="text-accent hover:underline">
            {showOthers ? 'Show only your network' : `Show ${others.length} from outside your network`}
          </button>
        )}
        <p>
          <button
            type="button"
            onClick={() => { setAsked(page.address); askRelays(); }}
            disabled={asking || !ndk}
            className="text-accent hover:underline disabled:opacity-40"
          >
            {asking ? 'Asking...' : 'Look for older comments'}
          </button>
          {asked === page.address && !asking
            ? total === 0 ? ' There are none on your relays.' : ''
            : ' Your relays then learn that you are on this page.'}
        </p>
      </div>
      <TalkedPages pubkey={pubkey} without={pageKey(page.address)} />
    </div>
  );
}
