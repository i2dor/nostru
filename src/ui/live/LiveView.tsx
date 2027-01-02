import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { zapInvoiceFromEvent, type NDKEvent } from '@nostr-dev-kit/ndk';
import { verifyEvent } from 'nostr-tools';
import { IconAlertTriangle, IconArrowBackUp, IconBolt, IconExternalLink, IconEyeOff, IconQuote, IconSend, IconTrash, IconX } from '@tabler/icons-react';
import { useNDK } from '../../core/ndk';
import { answeredIn, chatMessage, liveLink, LONGEST_MESSAGE, type Live } from '../../core/events/live';
import { warningOf } from '../../core/events/media';
import { publishDeletion, relaysHolding, sendTo, signPost } from '../../core/events/publish';
import { readZap, type LiveZap } from '../../core/live/boost';
import { hides as hidesInLive } from '../../core/live/hidden';
import { plain } from '../../core/relays/others';
import { addDeletedNote } from '../../core/store/deletedNotes';
import { getLiveScreen, readShare, saveLiveScreen } from '../../core/store/liveScreen';
import { exactTime, relativeTime } from '../../core/time';
import { useAccount } from '../context/AccountContext';
import { useNav } from '../context/NavContext';
import { useQuote } from '../context/QuoteContext';
import { FollowButton } from '../components/FollowButton';
import { Guard } from '../components/Guard';
import { ChatText } from '../components/NoteCard';
import { ZapModal } from '../components/ZapModal';
import { Spinner } from '../feed/EventCard';
import { useConfiguredRelays, useDeletedNotes } from '../feed/hooks';
import { useFeedRules, useHides } from '../feed/rules';
import { useFollowing } from '../feed/useFollowing';
import { putIn, WithExtras } from '../media/Extras';
import { Boosts, ZapBar } from './Boosts';
import { Announced, LiveState } from './LiveCard';
import { Divider } from './Divider';
import { DirectPlayer } from './DirectPlayer';
import { LivePlayer } from './LivePlayer';
import { useHidden } from './moderation';
import { useName } from './names';
import { hideFromChat, useStudio } from './studio';
import { useLive, useLiveChat, useReceiptKey } from './useLive';

const PAGE = 100;
const NEAR_END = 60; // pixels
const hue = (pubkey: string) => parseInt(pubkey.slice(0, 4), 16) % 360;

function Name({ pubkey, host }: { pubkey: string; host: boolean }) {
  const { push } = useNav();
  const name = useName(pubkey);
  return (
    <button type="button" onClick={() => push({ view: 'profile', pubkey })} className="mr-1.5 max-w-full break-all text-left font-medium hover:underline" style={{ color: `hsl(${hue(pubkey)} 55% 50%)` }}>
      {name}{host && <span className="ml-1 rounded bg-accent/15 px-1 text-[10px] text-accent">Host</span>}
    </button>
  );
}

function ZapLine({ zap, host }: { zap: LiveZap; host: string }) {
  return (
    <div className="rounded-lg bg-zap/10 px-2.5 py-1.5 text-sm" title={exactTime(zap.at)}>
      <IconBolt size={13} className="mr-1 inline text-zap" />
      {zap.by ? <Name pubkey={zap.by} host={zap.by === host} /> : <span className="mr-1.5 font-medium text-zinc-500">Someone</span>}
      <span className="font-semibold text-zap">{zap.sats.toLocaleString()} sats</span>
      {zap.words && <p className="whitespace-pre-wrap break-words text-zinc-700 dark:text-zinc-300">{zap.words}</p>}
    </div>
  );
}

const satsOf = (receipt: unknown): number | null => {
  try { return Math.round((zapInvoiceFromEvent(receipt as NDKEvent)?.amount ?? 0) / 1000) || null; } catch { return null; }
};

function Answered({ event }: { event: NDKEvent }) {
  const name = useName(event.pubkey);
  return (
    <p className="flex items-center gap-1 text-xs text-zinc-400">
      <IconArrowBackUp size={11} className="shrink-0" /><span className="min-w-0 truncate">{name}: {event.content.slice(0, 200)}</span>
    </p>
  );
}

function Message({ event, me, host, answered, onAnswer, onDelete, onHide }: {
  event: NDKEvent; me: string; host: string; answered?: NDKEvent; onAnswer: () => void; onDelete: () => void; onHide?: (all: boolean) => void;
}) {
  const [sure, setSure] = useState(false);
  const mine = event.pubkey === me;
  const small = 'text-zinc-400 transition-colors';
  return (
    <div className="group text-sm">
      {answered && <Answered event={answered} />}
      <div className="flex items-start gap-2">
        <div className="min-w-0 flex-1 whitespace-pre-wrap break-words leading-relaxed text-zinc-700 dark:text-zinc-300">
          <Name pubkey={event.pubkey} host={event.pubkey === host} />
          <ChatText content={event.content} showPictures={mine} />
        </div>
        <span title={exactTime(event.created_at ?? 0)} className="shrink-0 pt-0.5 text-[11px] text-zinc-400">{relativeTime(event.created_at ?? 0)}</span>
        {me && (sure ? (
          <span className="flex shrink-0 gap-2 pt-0.5 text-xs">
            {mine ? <button type="button" onClick={() => { setSure(false); onDelete(); }} className="font-medium text-red-500">Delete</button> : (
              <>
                <button type="button" onClick={() => onHide?.(false)} title="Nobody in this live sees this message any more" className="font-medium text-red-500">Hide</button>
                <button type="button" onClick={() => onHide?.(true)} title="Nobody in this live sees what they write any more" className="font-medium text-red-500">Hide all of theirs</button>
              </>
            )}
            <button type="button" onClick={() => setSure(false)} className="text-zinc-400">Keep</button>
          </span>
        ) : (
          <span className="flex shrink-0 gap-1.5 pt-1 opacity-40 transition-opacity focus-within:opacity-100 group-hover:opacity-100">
            <button type="button" onClick={onAnswer} aria-label="Answer" title="Answer" className={`${small} hover:text-accent`}><IconArrowBackUp size={13} /></button>
            {mine && <button type="button" onClick={() => setSure(true)} aria-label="Delete your message" title="Delete your message" className={`${small} hover:text-red-500`}><IconTrash size={13} /></button>}
            {!mine && onHide && <button type="button" onClick={() => setSure(true)} aria-label="Hide it from everyone in the live" title="Hide it from everyone in the live" className={`${small} hover:text-red-500`}><IconEyeOff size={13} /></button>}
          </span>
        ))}
      </div>
    </div>
  );
}

function Host({ me, live, onZap }: { me: string; live: Live; onZap: () => void }) {
  const { push } = useNav();
  const name = useName(live.host);
  const following = useFollowing(me, live.host);
  return (
    <>
      <div className="flex items-center gap-2">
        <div className="min-w-0 flex-1">
          <button type="button" onClick={() => push({ view: 'profile', pubkey: live.host })} className="block max-w-full truncate text-left text-sm font-medium hover:underline">{name}</button>
          <Announced live={live} />
        </div>
        {live.host !== me && (
          <button type="button" onClick={onZap} className="flex shrink-0 items-center gap-1 rounded-full bg-zap px-3.5 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-zap/90">
            <IconBolt size={13} /> Zap
          </button>
        )}
        {live.host !== me && <FollowButton following={following} />}
      </div>
      {following.error && <p role="alert" className="text-xs text-red-500">{following.error}</p>}
    </>
  );
}

export function LiveView({ event: opened }: { event: NDKEvent }) {
  const { ndk } = useNDK();
  const { session } = useAccount();
  const me = session.status === 'unlocked' ? session.account.pubkey : '';
  const configured = useConfiguredRelays();
  const quote = useQuote();
  const { sensitive } = useFeedRules();
  const hides = useHides();
  const deleted = useDeletedNotes();
  const { event, live } = useLive(opened);

  // The relays that a live names were picked by whoever made it. They are asked once the user takes part.
  const [joined, setJoined] = useState(false);
  const relayKey = live && configured ? JSON.stringify(Array.from(new Map([...(joined ? live.relays : []), ...configured].map(url => [plain(url), url])).values())) : '';
  const relays = useMemo(() => (relayKey ? JSON.parse(relayKey) as string[] : null), [relayKey]);
  const hidden = useHidden(live?.address);
  const { onAir } = useStudio();
  const chat = useLiveChat(live?.address, live?.host, relays);
  const receiptKey = useReceiptKey(live?.host, joined || (me !== '' && me === live?.host));

  const [sent, setSent] = useState<NDKEvent[]>([]);
  const [text, setText] = useState('');
  const [answerTo, setAnswerTo] = useState<NDKEvent | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [zapping, setZapping] = useState(false);
  const [revealed, setRevealed] = useState(false);
  const [screen, setScreen] = useState<HTMLDivElement | null>(null);
  const [share, setShare] = useState<number | null>(null);
  const [whole, setWhole] = useState(false);
  const [length, setLength] = useState(PAGE);
  const box = useRef<HTMLTextAreaElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const atEnd = useRef(true);

  useEffect(() => { void getLiveScreen().then(setShare); }, []);
  const changeShare = (wanted: number | null) => {
    const now = readShare(wanted);
    setShare(now);
    if (screen && now === null) screen.style.height = screen.style.maxHeight = ''; // also when it was only dragged
    void saveLiveScreen(now);
  };

  const zaps = useMemo(() => {
    const found = new Map<string, LiveZap>();
    for (const ev of live ? chat.events : []) {
      const zap = ev.kind === 9735 && readZap(ev, { address: live!.address, posts: chat.posts, key: receiptKey, isSigned: verifyEvent, satsOf });
      if (zap && !hides({ pubkey: zap.by ?? '', content: zap.words, tags: [] }) && !(zap.by && hidden.people.includes(zap.by))) found.set(ev.id, zap);
    }
    return found;
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chat.events, chat.posts, receiptKey, live?.address, hides, hidden]);
  const real = useMemo(() => (receiptKey ? Array.from(zaps.values()) : []), [zaps, receiptKey]);
  const lines = useMemo(() => {
    const all = new Map([...chat.events, ...sent].map(ev => [ev.id, ev]));
    return Array.from(all.values())
      .filter(ev => !deleted.has(ev.id) && (ev.kind === 9735 ? zaps.has(ev.id) : (ev.content.trim() !== '' && !hides(ev) && !hidesInLive(hidden, ev))))
      .sort((a, b) => (a.created_at ?? 0) - (b.created_at ?? 0));
  }, [chat.events, sent, deleted, hides, hidden, zaps]);
  const byId = useMemo(() => new Map(lines.map(ev => [ev.id, ev])), [lines]);
  const shown = lines.slice(-length);

  // It stays with the newest message, unless the user went back to read
  const last = shown[shown.length - 1]?.id;
  const toEnd = useCallback(() => { if (atEnd.current && list.current) list.current.scrollTop = list.current.scrollHeight; }, []);
  useLayoutEffect(toEnd, [last, toEnd]);
  useEffect(() => {
    if (!list.current) return;
    const watch = new ResizeObserver(toEnd);
    watch.observe(list.current);
    return () => watch.disconnect();
  }, [toEnd]);

  if (!live) return <p className="py-12 text-center text-sm text-zinc-400">This live cannot be read.</p>;
  const warning = sensitive === 'show' || revealed ? null : warningOf(event.tags, `${live.title} ${live.summary}`);

  const send = async () => {
    const content = text.trim();
    if (!ndk || !relays || busy || !content) return;
    if (content.length > LONGEST_MESSAGE) { setError(`A message has at most ${LONGEST_MESSAGE} characters.`); return; }
    setBusy(true);
    setError('');
    try {
      const signed = await signPost(ndk, chatMessage(live, content, answerTo ?? undefined));
      await sendTo(ndk, signed, Array.from(new Set([...live.relays, ...relays])));
      setJoined(true);
      atEnd.current = true;
      setSent(before => [...before, signed]);
      setText('');
      setAnswerTo(null);
      box.current?.focus();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No relay took your message.');
    } finally {
      setBusy(false);
    }
  };

  const remove = async (message: NDKEvent) => {
    if (!ndk || !me) return;
    setError('');
    try {
      await publishDeletion(ndk, message.id, message.kind ?? 1, Array.from(new Set([...live.relays, ...relaysHolding(ndk, message)])));
      await addDeletedNote(me, message.id);
    } catch {
      setError('Could not delete your message.');
    }
  };

  const icon = 'text-zinc-400 transition-colors hover:text-accent';
  return (
    <div className="flex h-full flex-col overflow-y-auto">
      {warning ? (
        <div className="shrink-0 space-y-1 border-b border-amber-200 bg-amber-50 px-4 py-4 dark:border-amber-800 dark:bg-amber-900/20">
          <p className="flex items-center gap-1.5 text-xs font-medium text-amber-600 dark:text-amber-400">
            <IconAlertTriangle size={13} /> Content warning{warning.reason ? `: ${warning.reason}` : ''}
          </p>
          <button type="button" onClick={() => setRevealed(true)} className="text-xs text-accent hover:underline">Show anyway</button>
        </div>
      ) : live.direct && live.status === 'live'
        ? <DirectPlayer live={live} me={me} onPlay={() => setJoined(true)} share={share} screenRef={setScreen} />
        : <LivePlayer live={live} onPlay={() => setJoined(true)} share={share} screenRef={setScreen} />}

      <div className={`shrink-0 space-y-2 px-4 pt-3 ${screen ? 'pb-1.5' : 'border-b border-zinc-100 pb-3 dark:border-zinc-800'}`}>
        <div className="flex items-center gap-3">
          <span className="min-w-0 flex-1"><LiveState live={live} /></span>
          {quote && me && <button type="button" onClick={() => quote(event)} aria-label="Post about this live" title="Post about this live" className={icon}><IconQuote size={16} /></button>}
          {!live.direct && <a href={liveLink(live)} target="_blank" rel="noopener noreferrer" aria-label="Open it on zap.stream" title="Open it on zap.stream" className={icon}><IconExternalLink size={16} /></a>}
        </div>
        <p className="break-words text-sm font-semibold leading-snug">{live.title}</p>
        {live.summary && (
          <button type="button" onClick={() => setWhole(now => !now)} aria-expanded={whole}
            className={`block w-full whitespace-pre-wrap break-words text-left text-xs leading-relaxed text-zinc-500 ${whole ? 'max-h-40 overflow-y-auto' : 'line-clamp-1'}`}>{live.summary}</button>
        )}
        <Host me={me} live={live} onZap={() => setZapping(true)} />
      </div>

      <Boosts zaps={real} screen={screen} />
      <ZapBar zaps={real} />

      {screen && <Divider screen={screen} chat={list.current} share={share} onShare={changeShare} />}

      <div
        ref={list}
        role="log"
        aria-label="Live chat"
        onScroll={e => { const el = e.currentTarget; atEnd.current = el.scrollHeight - el.scrollTop - el.clientHeight < NEAR_END; }}
        className="min-h-[6rem] flex-1 space-y-2 overflow-y-auto px-4 py-3"
      >
        {lines.length > shown.length && (
          <button type="button" onClick={() => { atEnd.current = false; setLength(n => n + PAGE); }} className="text-xs text-accent hover:underline">Show earlier messages</button>
        )}
        {shown.map(ev => (ev.kind === 9735
          ? <ZapLine key={ev.id} zap={zaps.get(ev.id)!} host={live.host} />
          : (
            <Guard key={ev.id} small what="This message"><Message event={ev} me={me} host={live.host} answered={byId.get(answeredIn(ev) ?? '')}
              onAnswer={() => { setAnswerTo(ev); box.current?.focus(); }} onDelete={() => void remove(ev)}
              onHide={onAir && onAir.address === live.address ? all => hideFromChat(all ? { person: ev.pubkey } : { message: ev.id }) : undefined} /></Guard>
          )))}
        {lines.length === 0 && (chat.asked ? <p className="py-6 text-center text-sm text-zinc-400">No messages yet.</p> : <Spinner />)}
      </div>

      {!joined && live.relays.length > 0 && (
        <p className="shrink-0 px-4 pb-1 text-[11px] text-zinc-400">
          Messages from your relays.{' '}
          <button type="button" onClick={() => setJoined(true)} className="text-accent hover:underline">Ask the relays of this live too</button>
        </p>
      )}

      {me && (
        <div className="shrink-0 border-t border-zinc-100 px-3 py-2 dark:border-zinc-800">
          {answerTo && (
            <div className="mb-2 flex items-center gap-2 text-xs text-zinc-500">
              <span className="min-w-0 flex-1"><Answered event={answerTo} /></span>
              <button type="button" onClick={() => setAnswerTo(null)} aria-label="Do not answer it" title="Do not answer it" className="shrink-0 text-zinc-400 hover:text-red-500"><IconX size={13} /></button>
            </div>
          )}
          {error && <p role="alert" className="mb-1 text-xs text-red-500">{error}</p>}
          <WithExtras above onGif={gif => { setText(t => `${t.trimEnd()} ${gif}`.trim()); box.current?.focus(); }}
            onEmoji={emoji => putIn(box.current, text, emoji, setText)} disabled={busy}>
            {extras => (
              <div className="flex items-end gap-2">
                <div className="flex items-center gap-1.5 pb-2">{extras}</div>
                <textarea
                  ref={box}
                  value={text}
                  onChange={e => setText(e.target.value)}
                  onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); void send(); } }}
                  rows={1}
                  placeholder="Write in the chat, everyone can read it"
                  className="max-h-24 min-w-0 flex-1 resize-none overflow-y-auto rounded-2xl border border-zinc-200 bg-transparent px-3 py-2 text-sm focus:outline-none focus:ring-1 focus:ring-accent dark:border-zinc-700"
                />
                <button type="button" onClick={() => void send()} disabled={busy || !text.trim() || !relays} aria-label="Send"
                  className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-accent text-white transition-colors hover:bg-accent/90 disabled:opacity-40">
                  {busy ? <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-white/30 border-t-white" /> : <IconSend size={15} />}
                </button>
              </div>
            )}
          </WithExtras>
        </div>
      )}
      {zapping && <ZapModal event={event} to={live.host} onClose={() => setZapping(false)} />}
    </div>
  );
}
