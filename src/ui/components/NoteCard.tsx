import { createContext, memo, useState, useCallback, useContext, useEffect, useMemo, useRef, type ReactNode } from 'react';
import { NDKEvent } from '@nostr-dev-kit/ndk';
import { nip19 } from 'nostr-tools';
import {
  IconMessageCircle, IconRepeat, IconHeart, IconBolt,
  IconRosetteDiscountCheckFilled, IconBookmark, IconBookmarkFilled,
  IconDots, IconPin, IconPencil, IconAlertTriangle, IconTrash,
  IconX, IconDownload, IconArrowUpRight, IconPlayerPlayFilled, IconMailForward, IconNotes
} from '@tabler/icons-react';
import { encodePubkey, truncateNpub } from '../../core/keys';
import { exactTime, relativeTime } from '../../core/time';
import { useProfile, useNip05, useNoteStats, useBookmarks, useMutes, usePins, useDeleted, useDeletedNotes } from '../feed/hooks';
import { NearContext, useNear } from '../feed/near';
import { useFeedRules } from '../feed/rules';
import { hasOwnMark } from '../../core/feed/maker';
import { useNDK } from '../../core/ndk';
import { useAccount } from '../context/AccountContext';
import { publishLike, publishRepost } from '../../core/events/reactions';
import { publishDeletion, publishNote, relaysHolding } from '../../core/events/publish';
import { publishBookmarkList, publishMuteList, publishPinList } from '../../core/events/lists';
import { runListAction } from '../../core/events/listAction';
import { addBookmark, removeBookmark } from '../../core/store/bookmarks';
import { addMute, removeMute } from '../../core/store/mutes';
import { addressOf } from '../../core/events/deletion';
import { wordsOf } from '../../core/events/text';
import { LIVE_KIND, withoutInvitation } from '../../core/events/live';
import { POLL_KIND } from '../../core/events/poll';
import { captionOf, isMediaKind, linkedFiles, mediaOf, warningOf, type MediaFile } from '../../core/events/media';
import { readInvoice } from '../../core/wallet/invoice';
import { addPin, removePin } from '../../core/store/pins';
import { addDeletedNote } from '../../core/store/deletedNotes';
import { useListActionConfirm, useShowMessage } from '../context/ListActionContext';
import { useNav } from '../context/NavContext';
import { useQuote } from '../context/QuoteContext';
import { LiveCard } from '../live/LiveCard';
import { PollBox } from '../polls/PollBox';
import { InvoiceCard } from './InvoiceCard';
import { ZapModal } from './ZapModal';
import { Lightbox, type OpenPictures, type Shown } from './Lightbox';
import { MakerMark, MakerRing } from './MakerBadge';
import { fileKind } from '../../core/events/files';
import { isId } from '../../core/events/tree';
import { Guard } from './Guard';
import { BadgeMark } from '../badges/Badges';
import { MediaFiles, Pictures, Video } from './MediaFiles';
import { RepostButton } from './RepostButton';
import { RewriteNote } from './RewriteNote';
import { pageOf } from '../../core/pages/comments';
import { commentOf, HIGHLIGHT_KIND } from '../../core/pages/highlights';
import { shortAddress } from '../../core/pages/address';
import { clock, startOf, youtubeId } from '../../core/clip/video';
import { cutAtMoments, secondsOf } from '../../core/pages/moments';
import { MomentContext } from '../pages/moments';

// Nostr media hosts that serve images at extension-less paths
const IMAGE_HOSTS = /^https:\/\/(void\.cat\/d\/|nostr\.build\/i\/|image\.nostr\.build\/|cdn\.nostr\.build\/i\/|nostrimg\.com\/[^/]+\/|files\.sovbit\.host\/|cdn\.satellite\.earth\/|i\.imgur\.com\/|i\.ibb\.co\/[^/]+\/)/i;

type NaddrData = { identifier: string; pubkey: string; ndkKind: number; relays?: string[] };

type Segment =
  | { kind: 'text'; value: string }
  | { kind: 'image'; url: string; file?: MediaFile }
  | { kind: 'video'; url: string; file?: MediaFile }
  | { kind: 'url'; url: string }
  | { kind: 'invoice'; code: string }
  | { kind: 'hashtag'; tag: string }
  | { kind: 'nostr-profile'; pubkey: string; raw: string }
  | { kind: 'nostr-event'; eventId: string; author?: string; raw: string }
  | { kind: 'nostr-address' } & NaddrData;

const LONGEST_ADDRESS = 2000;

// How much of a post is drawn at once. The rest is one click away, so that nobody can fill the page with one post.
const FIRST_LETTERS = 6000;
const MOST = { quotes: 5, inQuote: 1, tries: 6, videos: 4, invoices: 4, pictures: 40 };
const MOST_LINKS = 10; // to quotes that are not drawn

const TOKEN_RE = /(https?:\/\/\S+)|(#[\w-￿]+)|(nostr:[a-z0-9]+)|((?:lightning:)?\blnbc[a-z0-9]{100,})/gi;

function parseSegments(content: string, files?: Map<string, MediaFile>): Segment[] {
  const segments: Segment[] = [];
  let last = 0;
  let m: RegExpExecArray | null;

  while ((m = TOKEN_RE.exec(content)) !== null) {
    if (m.index > last) segments.push({ kind: 'text', value: content.slice(last, m.index) });
    const token = m[0];

    if (token.startsWith('nostr:')) {
      try {
        const decoded = nip19.decode(token.slice(6));
        if (decoded.type === 'npub') {
          segments.push({ kind: 'nostr-profile', pubkey: decoded.data as string, raw: token });
        } else if (decoded.type === 'nprofile') {
          segments.push({ kind: 'nostr-profile', pubkey: (decoded.data as { pubkey: string }).pubkey, raw: token });
        } else if (decoded.type === 'note') {
          segments.push({ kind: 'nostr-event', eventId: decoded.data as string, raw: token });
        } else if (decoded.type === 'nevent') {
          segments.push({ kind: 'nostr-event', eventId: decoded.data.id, author: decoded.data.author, raw: token });
        } else if (decoded.type === 'naddr') {
          const d = decoded.data as { identifier: string; pubkey: string; kind: number; relays?: string[] };
          segments.push({ kind: 'nostr-address', identifier: d.identifier, pubkey: d.pubkey, ndkKind: d.kind, relays: d.relays });
        } else {
          segments.push({ kind: 'text', value: token });
        }
      } catch {
        segments.push({ kind: 'text', value: token });
      }
    } else if (/^(?:lightning:)?lnbc/i.test(token)) {
      segments.push(readInvoice(token) ? { kind: 'invoice', code: token } : { kind: 'text', value: token });
    } else if (token.startsWith('#')) {
      segments.push({ kind: 'hashtag', tag: token.slice(1) });
    } else if (files?.has(token)) {
      const file = files.get(token)!;
      segments.push({ kind: file.type, url: token, file });
    } else if (token.length > LONGEST_ADDRESS) {
      segments.push({ kind: 'text', value: token });
    } else if (fileKind(token) || IMAGE_HOSTS.test(token)) {
      segments.push({ kind: fileKind(token) ?? 'image', url: token });
    } else {
      segments.push({ kind: 'url', url: token });
    }

    last = m.index + token.length;
  }

  if (last < content.length) segments.push({ kind: 'text', value: content.slice(last) });
  return segments;
}

function Avatar({
  pubkey, name, picture, size = 9, onClick,
}: { pubkey: string; name?: string; picture?: string; size?: number; onClick?: () => void }) {
  const [imgFailed, setImgFailed] = useState(false);
  const initials = (name ?? pubkey).slice(0, 2).toUpperCase();
  const hue = parseInt(pubkey.slice(0, 4), 16) % 360;
  const cls = `w-${size} h-${size} rounded-full shrink-0 focus:outline-none overflow-hidden`;
  const handleClick = useCallback((e: React.MouseEvent) => { e.stopPropagation(); onClick?.(); }, [onClick]);

  if (picture && !imgFailed) {
    return (
      <button onClick={handleClick} className={cls} aria-label="View profile">
        <img src={picture} alt="" className="w-full h-full object-cover" onError={() => setImgFailed(true)} loading="lazy" decoding="async" />
      </button>
    );
  }
  return (
    <button onClick={handleClick} className={`${cls} flex items-center justify-center text-xs font-medium text-white`}
      style={{ backgroundColor: `hsl(${hue} 60% 45%)` }} aria-label="View profile">
      {initials}
    </button>
  );
}

function NostrProfileMention({ pubkey }: { pubkey: string; raw: string }) {
  const profile = useProfile(pubkey);
  const { push } = useNav();
  const display = profile?.displayName ?? profile?.name ?? truncateNpub(encodePubkey(pubkey));
  return (
    <button onClick={e => { e.stopPropagation(); push({ view: 'profile', pubkey }); }} className="text-accent hover:underline font-medium">
      @{display}
    </button>
  );
}

// How many quotes the reader is inside of. A quote shows its own quotes, and the ones inside those are links.
const QuoteDepth = createContext(0);

// Pictures load late, so the height is watched. What does not fit is one click away.
function Shortened({ children }: { children: ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  const inside = useRef<HTMLDivElement>(null);
  const [cut, setCut] = useState(false);
  useEffect(() => {
    const watch = new ResizeObserver(() => setCut((inside.current?.offsetHeight ?? 0) > (box.current?.clientHeight ?? 0) + 1));
    watch.observe(inside.current!);
    return () => watch.disconnect();
  }, []);
  return (
    <>
      <div ref={box} className="max-h-[36rem] overflow-hidden"><div ref={inside}>{children}</div></div>
      {cut && <p className="text-xs text-accent">Show the whole post</p>}
    </>
  );
}

// What a post says, drawn the same way in its own card and where someone quotes it
function PostBody({ event, onImageClick }: { event: NDKEvent; onImageClick?: OpenPictures }) {
  if (event.kind === HIGHLIGHT_KIND) return <Highlight event={event} onImageClick={onImageClick} />;
  const media = mediaOf(event);
  return (
    <>
      <MediaFiles event={event} onImageClick={onImageClick} />
      <ContentRenderer
        content={media ? captionOf(event, media) : event.content}
        tags={media ? undefined : event.tags}
        onImageClick={onImageClick}
      />
      {event.kind === POLL_KIND && <PollBox event={event} />}
    </>
  );
}

// A post quoted inside another one. A content warning holds here too.
export function QuotedBody({ event, onImageClick }: { event: NDKEvent; onImageClick?: OpenPictures }) {
  const depth = useContext(QuoteDepth);
  const [revealed, setRevealed] = useState(false);
  const { sensitive } = useFeedRules();
  const warning = sensitive === 'show' ? null : warningOf(event.tags, event.content);
  if (warning && !revealed) {
    return (
      <p className="flex items-center gap-1.5 text-xs text-amber-600 dark:text-amber-400">
        <IconAlertTriangle size={13} className="shrink-0" />
        <span>Content warning{warning.reason ? `: ${warning.reason}` : ''}</span>
        <button onClick={e => { e.stopPropagation(); setRevealed(true); }} className="text-accent hover:underline shrink-0">Show anyway</button>
      </p>
    );
  }
  const title = event.tags.find(t => t[0] === 'title')?.[1] ?? event.tags.find(t => t[0] === 'name')?.[1];
  if (addressOf(event) && !isMediaKind(event.kind)) {
    return (
      <>
        {title && <p className="font-semibold text-zinc-800 dark:text-zinc-200 text-sm leading-snug">{title}</p>}
        <p className="text-zinc-600 dark:text-zinc-400 whitespace-pre-wrap break-words line-clamp-4 leading-relaxed text-xs">{(event.content || (event.tags.find(t => t[0] === 'summary')?.[1] ?? '')).slice(0, 300)}</p>
      </>
    );
  }
  return <QuoteDepth.Provider value={depth + 1}><PostBody event={event} onImageClick={onImageClick} /></QuoteDepth.Provider>;
}

// A click anywhere on the quoted post opens the original, its pictures included
function QuotedCard({ event }: { event: NDKEvent }) {
  const { push } = useNav();
  const gone = useDeleted(event);
  const profile = useProfile(event.pubkey);
  const open = () => push(event.kind === 30023 ? { view: 'article', event } : { view: 'thread', event });
  if (gone) return <p className="text-xs italic text-zinc-400">This post was deleted by its author.</p>;
  if (event.kind === LIVE_KIND) return <LiveCard event={event} framed />;
  return (
    <div
      className="quoted mt-1 rounded-xl border border-zinc-200 dark:border-zinc-700 hover:border-zinc-300 dark:hover:border-zinc-600 px-3 py-2 text-sm space-y-1 cursor-pointer transition-colors [&_button]:cursor-pointer [&_img]:cursor-pointer"
      onClick={e => { e.stopPropagation(); open(); }}
    >
      <div className="flex items-center gap-1.5 text-xs text-zinc-500 dark:text-zinc-400 font-medium">
        <span className="truncate">{profile?.displayName ?? profile?.name ?? truncateNpub(encodePubkey(event.pubkey))}</span>
        <MakerMark pubkey={event.pubkey} size={12} />
        <BadgeMark pubkey={event.pubkey} size={14} />
        {event.created_at && <span title={exactTime(event.created_at)} className="shrink-0 text-zinc-400">{relativeTime(event.created_at)}</span>}
        <button
          className="ml-auto shrink-0 text-zinc-400 hover:text-accent transition-colors"
          aria-label="Open the quoted post"
          onClick={e => { e.stopPropagation(); open(); }}
        >
          <IconArrowUpRight size={13} />
        </button>
      </div>
      <Shortened><QuotedBody event={event} onImageClick={open} /></Shortened>
    </div>
  );
}

export function EmbeddedNote({ eventId, author }: { eventId: string; author?: string }) {
  const { ndk } = useNDK();
  const { push } = useNav();
  const deep = useContext(QuoteDepth) > 1;
  const near = useContext(NearContext);
  const [ev, setEv] = useState<NDKEvent | null>();
  useEffect(() => {
    if (!ndk || !eventId || deep || !near) return;
    let cancelled = false;
    // With the author named, NDK asks the relays where that person writes
    ndk.fetchEvent(eventId)
      .then(e => e ?? (author ? ndk.fetchEvent({ ids: [eventId], authors: [author] }) : null))
      .then(e => { if (!cancelled) setEv(e); }).catch(() => { if (!cancelled) setEv(null); });
    return () => { cancelled = true; };
  }, [ndk, eventId, author, deep, near]);
  if (deep) {
    return <button onClick={e => { e.stopPropagation(); push({ view: 'event-ref', eventId }); }} className="text-xs text-accent hover:underline">Open the quoted post</button>;
  }
  if (ev === undefined) return <span className="inline-block text-xs text-zinc-400 italic">loading note...</span>;
  if (!ev) return <p className="text-xs italic text-zinc-400">The quoted post was not found on your relays.</p>;
  return <Guard small what="The quoted post"><QuotedCard event={ev} /></Guard>;
}

export function EmbeddedAddress({ identifier, pubkey, ndkKind }: NaddrData) {
  const { ndk } = useNDK();
  const deep = useContext(QuoteDepth) > 1;
  const near = useContext(NearContext);
  const [ev, setEv] = useState<NDKEvent | null>();
  useEffect(() => {
    if (!ndk || deep || !near) return;
    let cancelled = false;
    ndk.fetchEvent({ kinds: [ndkKind], authors: [pubkey], '#d': [identifier] }).then(e => { if (!cancelled) setEv(e); }).catch(() => { if (!cancelled) setEv(null); });
    return () => { cancelled = true; };
  }, [ndk, ndkKind, pubkey, identifier, deep, near]);
  if (deep) return null; // the quote that holds it is one click away
  if (ev === undefined) return <span className="inline-block text-xs text-zinc-400 italic">loading...</span>;
  if (!ev) return <p className="text-xs italic text-zinc-400">The quoted post was not found on your relays.</p>;
  return <Guard small what="The quoted post"><QuotedCard event={ev} /></Guard>;
}

// The small picture of a YouTube video. The video itself plays on YouTube.
function YouTubeCard({ url }: { url: string }) {
  const start = startOf(url);
  return (
    <a href={url} target="_blank" rel="noopener noreferrer" aria-label="Watch on YouTube" title="Watch on YouTube"
      onClick={e => e.stopPropagation()} className="relative block aspect-video max-w-md rounded-lg overflow-hidden bg-zinc-100 dark:bg-zinc-800">
      <img src={`https://i.ytimg.com/vi/${youtubeId(url)}/hqdefault.jpg`} alt="" loading="lazy" decoding="async" referrerPolicy="no-referrer"
        className="w-full h-full object-cover" onError={e => { (e.currentTarget as HTMLImageElement).parentElement!.style.display = 'none'; }} />
      <span className="absolute inset-0 flex items-center justify-center">
        <span className="flex items-center justify-center w-12 h-12 rounded-full bg-black/70 text-white"><IconPlayerPlayFilled size={22} /></span>
      </span>
      {start > 0 && <span className="absolute bottom-2 right-2 px-1.5 py-0.5 rounded bg-black/80 text-white text-xs tabular-nums">from {clock(start)}</span>}
    </a>
  );
}

// Speculatively tries to load any URL as an image.
// Shows when loaded (with lightbox); stays invisible on error so text link remains.
function TryImage({ url, onImageClick }: { url: string; onImageClick?: OpenPictures }) {
  const [loaded, setLoaded] = useState(false);
  if (onImageClick) {
    return (
      <button
        onClick={e => { e.stopPropagation(); if (loaded) onImageClick([{ urls: [url] }], 0); }}
        className={`${loaded ? 'block' : 'hidden'} max-w-full`}
      >
        <img src={url} alt="" loading="lazy" decoding="async"
          className="rounded-xl max-h-[min(var(--tall),80vh)] max-w-full object-contain cursor-zoom-in"
          onLoad={() => setLoaded(true)}
          onError={e => { (e.currentTarget as HTMLImageElement).parentElement!.style.display = 'none'; }}
        />
      </button>
    );
  }
  return (
    <img src={url} alt="" loading="lazy" decoding="async"
      className={`rounded-xl max-h-[min(var(--tall),80vh)] max-w-full object-contain ${loaded ? 'block' : 'hidden'}`}
      onLoad={() => setLoaded(true)}
      onError={e => { (e.currentTarget as HTMLImageElement).style.display = 'none'; }}
    />
  );
}

// Each once, and only the first few
function firstOf<T>(list: T[], keyOf: (one: T) => string, most: number): { shown: T[]; more: T[] } {
  const all = [...new Map(list.map(one => [keyOf(one), one])).values()];
  return { shown: all.slice(0, most), more: all.slice(most) };
}

// Words. Next to a video, a moment such as 12:34 goes there.
function Plain({ text }: { text: string }) {
  const goTo = useContext(MomentContext);
  if (!goTo) return <span>{text}</span>;
  return <span>{cutAtMoments(text).map((piece, i) => (i % 2
    ? <button key={i} type="button" title="Go there in the video" onClick={e => { e.stopPropagation(); goTo(secondsOf(piece)); }} className="text-accent tabular-nums hover:underline">{piece}</button>
    : piece))}</span>;
}

function ContentRenderer({ content, tags, onImageClick }: { content: string; tags?: string[][]; onImageClick?: OpenPictures }) {
  const { push } = useNav();
  const depth = useContext(QuoteDepth);
  const [whole, setWhole] = useState(false);
  const long = !whole && content.length > FIRST_LETTERS;
  const segments = useMemo(() => parseSegments(withoutInvitation(long ? `${content.slice(0, FIRST_LETTERS)}...` : content), tags && linkedFiles(tags)), [content, tags, long]);
  const inlineSegs = wordsOf(segments, s => s.kind === 'image' || s.kind === 'video' || s.kind === 'nostr-event' || s.kind === 'nostr-address' || s.kind === 'invoice');
  const invoiceSegs = segments.filter(s => s.kind === 'invoice') as Extract<Segment, { kind: 'invoice' }>[];
  const imageSegs = segments.filter(s => s.kind === 'image') as Extract<Segment, { kind: 'image' }>[];
  const urlSegs = segments.filter(s => s.kind === 'url') as Extract<Segment, { kind: 'url' }>[];
  const videoSegs = segments.filter(s => s.kind === 'video') as Extract<Segment, { kind: 'video' }>[];
  const eventSegs = segments.filter(s => s.kind === 'nostr-event') as Extract<Segment, { kind: 'nostr-event' }>[];
  const addressSegs = segments.filter(s => s.kind === 'nostr-address') as (NaddrData & { kind: 'nostr-address' })[];
  const mostQuotes = depth > 0 ? MOST.inQuote : MOST.quotes;
  const quotes = firstOf(eventSegs, seg => seg.eventId, mostQuotes);
  const addresses = firstOf(addressSegs, seg => `${seg.ndkKind}:${seg.pubkey}:${seg.identifier}`, Math.max(0, mostQuotes - quotes.shown.length));
  const hasText = inlineSegs.some(s => s.kind !== 'text' || s.value.trim().length > 0);
  return (
    <div className="space-y-2">
      {hasText && (
        <p className="text-sm text-zinc-700 dark:text-zinc-300 whitespace-pre-wrap break-words leading-relaxed">
          {inlineSegs.map((seg, i) => {
            if (seg.kind === 'text') return <Plain key={i} text={seg.value} />;
            if (seg.kind === 'hashtag') return (
              <button key={i} onClick={e => { e.stopPropagation(); push({ view: 'search', query: `#${seg.tag}` }); }} className="text-accent hover:underline">#{seg.tag}</button>
            );
            if (seg.kind === 'url') return (
              <a key={i} href={seg.url} target="_blank" rel="noopener noreferrer" className="text-accent underline break-all" onClick={e => e.stopPropagation()}>{seg.url}</a>
            );
            if (seg.kind === 'nostr-profile') return <NostrProfileMention key={i} pubkey={seg.pubkey} raw={seg.raw} />;
            return null;
          })}
        </p>
      )}
      {imageSegs.length > 0 && <Pictures files={firstOf(imageSegs, seg => seg.url, MOST.pictures).shown.map(seg => seg.file ?? { type: 'image', urls: [seg.url] })} onOpen={onImageClick} />}
      {/* Try every unrecognised URL as a hidden image - shows only when it loads successfully */}
      {long && <button type="button" onClick={e => { e.stopPropagation(); setWhole(true); }} className="text-xs text-accent hover:underline">Show the whole text</button>}
      {firstOf(urlSegs.filter(seg => seg.url.startsWith('https:')), seg => seg.url, MOST.tries).shown.map((seg, i) => (youtubeId(seg.url)
        ? <YouTubeCard key={`try-${i}`} url={seg.url} />
        : <TryImage key={`try-${i}`} url={seg.url} onImageClick={onImageClick} />
      ))}
      {firstOf(invoiceSegs, seg => seg.code, MOST.invoices).shown.map((seg, i) => <InvoiceCard key={i} code={seg.code} />)}
      {firstOf(videoSegs, seg => seg.url, MOST.videos).shown.map((seg, i) => (
        <Video key={i} file={seg.file ?? { type: 'video', urls: [seg.url] }} />
      ))}
      {quotes.shown.map(seg => <EmbeddedNote key={seg.eventId} eventId={seg.eventId} author={seg.author} />)}
      {addresses.shown.map((seg, i) => <EmbeddedAddress key={i} identifier={seg.identifier} pubkey={seg.pubkey} ndkKind={seg.ndkKind} relays={seg.relays} />)}
      {quotes.more.length + addresses.more.length > 0 && (
        <p className="flex flex-wrap gap-x-3 gap-y-1 text-xs text-zinc-400">
          {quotes.more.slice(0, MOST_LINKS).map((seg, i) => (
            <button key={seg.eventId} type="button" onClick={e => { e.stopPropagation(); push({ view: 'event-ref', eventId: seg.eventId }); }} className="text-accent hover:underline">Quoted post {quotes.shown.length + i + 1}</button>
          ))}
          {addresses.more.slice(0, MOST_LINKS).map((seg, i) => (
            <button key={`a${i}`} type="button" onClick={e => { e.stopPropagation(); push({ view: 'address-ref', kind: seg.ndkKind, pubkey: seg.pubkey, identifier: seg.identifier }); }} className="text-accent hover:underline">Another quote</button>
          ))}
        </p>
      )}
    </div>
  );
}

// The words of a chat, in one piece. Many strangers write there at once, so their pictures wait for a click.
const LONGEST_CHAT = 5000;

export function ChatText({ content: written, showPictures }: { content: string; showPictures: boolean }) {
  const content = written.length > LONGEST_CHAT ? `${written.slice(0, LONGEST_CHAT)}...` : written;
  const { push } = useNav();
  const [opened, setOpened] = useState<string[]>([]);
  const segments = useMemo(() => parseSegments(content), [content]);
  return (
    <>
      {segments.map((seg, i) => {
        if (seg.kind === 'text') return <span key={i}>{seg.value}</span>;
        if (seg.kind === 'hashtag') return <button key={i} onClick={() => push({ view: 'search', query: `#${seg.tag}` })} className="text-accent hover:underline">#{seg.tag}</button>;
        if (seg.kind === 'nostr-profile') return <NostrProfileMention key={i} pubkey={seg.pubkey} raw={seg.raw} />;
        if (seg.kind === 'nostr-event') return <button key={i} onClick={() => push({ view: 'event-ref', eventId: seg.eventId })} className="text-accent hover:underline">a post</button>;
        if (seg.kind === 'nostr-address') return <button key={i} onClick={() => push({ view: 'address-ref', kind: seg.ndkKind, pubkey: seg.pubkey, identifier: seg.identifier })} className="text-accent hover:underline">a post</button>;
        if (seg.kind === 'invoice') return <InvoiceCard key={i} code={seg.code} />;
        if (seg.kind !== 'image') return <a key={i} href={seg.url} target="_blank" rel="noopener noreferrer" className="text-accent underline break-all">{seg.url}</a>;
        if (!showPictures && !opened.includes(seg.url)) return <button key={i} onClick={() => setOpened(before => [...before, seg.url])} className="text-accent hover:underline">Show the picture</button>;
        return <img key={i} src={seg.url} alt="" className="my-1 block max-h-40 max-w-full rounded-lg object-contain" onError={e => { e.currentTarget.style.display = 'none'; }} />;
      })}
    </>
  );
}

// Words that someone marked, on a web page or in a post, with what they say about them
function Highlight({ event, onImageClick }: { event: NDKEvent; onImageClick?: OpenPictures }) {
  const comment = commentOf(event);
  const post = event.tags.find(t => t[0] === 'e' && t[3] !== 'mention' && isId(t[1]))?.[1];
  const [kind, author, ...d] = (event.tags.find(t => t[0] === 'a' && t[3] !== 'mention')?.[1] ?? '').split(':');
  return (
    <div className="space-y-2">
      {comment && <ContentRenderer content={comment} tags={event.tags} onImageClick={onImageClick} />}
      {event.content.trim() && (
        <blockquote className="border-l-4 border-accent/60 bg-accent/10 rounded-r-lg px-3 py-2 text-sm text-zinc-700 dark:text-zinc-300 whitespace-pre-wrap break-words leading-relaxed">
          {event.content.slice(0, FIRST_LETTERS)}
        </blockquote>
      )}
      {author ? <EmbeddedAddress identifier={d.join(':')} pubkey={author} ndkKind={Number(kind)} /> : post ? <EmbeddedNote eventId={post} /> : null}
    </div>
  );
}

function StatCount({ n }: { n: number }) {
  if (n === 0) return null;
  return <span className="text-xs tabular-nums">{n}</span>;
}

// Whatever a post holds, it can only take itself away
export function NoteCard(props: Parameters<typeof WholeNoteCard>[0]) {
  return <Guard small what="This post" again={props.event.id}><CalmNoteCard {...props} /></Guard>;
}

// Drawn again only when something about this post changed, not each time the list around it grows
const CalmNoteCard = memo(WholeNoteCard);

function WholeNoteCard({ event, pinned = false, showDeleted = false, hidePage = false, opened = false }: {
  event: NDKEvent;
  pinned?: boolean;
  showDeleted?: boolean; // says that the post is gone, where a gap would puzzle the reader
  opened?: boolean; // the post that the screen is about, which says when exactly it was written
  hidePage?: boolean; // the web page that a comment is about, where the screen already names it
}) {
  const ts = event.created_at ?? 0;
  const { ndk } = useNDK();
  const { push } = useNav();
  const quote = useQuote();
  const { session } = useAccount();
  const selfPubkey = session.status === 'unlocked' || session.status === 'locked' ? session.account.pubkey : '';
  const isSelfNote = !!selfPubkey && event.pubkey === selfPubkey;

  const profile = useProfile(event.pubkey);
  const cardRef = useRef<HTMLElement>(null);
  const near = useNear(cardRef);
  const verified = useNip05(profile?.nip05 ?? undefined, event.pubkey, near);
  const stats = useNoteStats(event, near);
  const deletedNotes = useDeletedNotes();
  const bookmarks = useBookmarks();
  const mutes = useMutes();
  const pins = usePins();

  const isBookmarked = bookmarks.has(event.id);
  const isMuted = mutes.has(event.pubkey);
  const isPinned = pins.has(event.id);

  const [likedNow, setLiked] = useState(false); // before a relay hands it back
  const liked = likedNow || stats.mine.liked;
  const [liking, setLiking] = useState(false);
  const [repostedNow, setReposted] = useState(false);
  const reposted = repostedNow || stats.mine.reposted;
  const [zapOpen, setZapOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleted, setDeleted] = useState(false);
  const [rewriting, setRewriting] = useState(false);
  const [newVersion, setNewVersion] = useState<NDKEvent | null>(null);
  const [oldRemains, setOldRemains] = useState(false);
  const [cwRevealed, setCwRevealed] = useState(false);
  const [lightbox, setLightbox] = useState<{ pictures: Shown[]; at: number } | null>(null);
  const openPictures = useCallback<OpenPictures>((pictures, at) => setLightbox({ pictures, at }), []);
  const closePictures = useCallback(() => setLightbox(null), []);
  const [actionError, setActionError] = useState('');
  const confirm = useListActionConfirm();
  const showMessage = useShowMessage();

  const { sensitive } = useFeedRules();
  const contentWarning = sensitive === 'show' ? null : warningOf(event.tags, event.content);
  const page = hidePage ? null : pageOf(event);
  const name = profile?.displayName ?? profile?.name;
  const picture = profile?.picture ?? undefined;
  const display = name ?? truncateNpub(encodePubkey(event.pubkey));

  const goProfile = useCallback(() => push({ view: 'profile', pubkey: event.pubkey }), [push, event.pubkey]);
  const goThread = useCallback(() => push({ view: 'thread', event }), [push, event]);

  const handleLike = useCallback(async (e: React.MouseEvent) => {
    e.stopPropagation();
    if (!ndk || liked || liking) return;
    setActionError('');
    setLiking(true); setLiked(true);
    try { await publishLike(ndk, event); } catch { setLiked(false); setActionError('Could not send reaction'); } finally { setLiking(false); }
  }, [ndk, liked, liking, event]);

  const handleRepost = useCallback(async () => {
    if (!ndk || reposted) return;
    setActionError('');
    setReposted(true);
    try { await publishRepost(ndk, event); } catch { setReposted(false); setActionError('Could not repost'); }
  }, [ndk, reposted, event]);

  const handleBookmark = useCallback(async (e: React.MouseEvent) => {
    if (!selfPubkey) return;
    e.stopPropagation();
    setActionError('');
    if (isBookmarked) {
      await removeBookmark(selfPubkey, event.id);
      if (ndk) await runListAction({
        publish: (force) => publishBookmarkList(ndk, 'remove', event.id, force ? { force } : undefined),
        confirm,
        revert: () => { void addBookmark(selfPubkey, event.id); },
        onError: setActionError,
      });
    } else {
      await addBookmark(selfPubkey, event.id);
      if (ndk) await runListAction({
        publish: (force) => publishBookmarkList(ndk, 'add', event.id, force ? { force } : undefined),
        confirm,
        revert: () => { void removeBookmark(selfPubkey, event.id); },
        onError: setActionError,
      });
    }
  }, [event.id, isBookmarked, ndk, selfPubkey, confirm]);

  const handleMuteToggle = useCallback(async () => {
    if (!selfPubkey) return;
    setMenuOpen(false);
    showMessage('');
    if (isMuted) {
      await removeMute(selfPubkey, event.pubkey);
      if (ndk) await runListAction({
        publish: (force) => publishMuteList(ndk, 'remove', event.pubkey, force ? { force } : undefined),
        confirm,
        revert: () => { void addMute(selfPubkey, event.pubkey); },
        onError: showMessage,
      });
    } else {
      await addMute(selfPubkey, event.pubkey);
      if (ndk) await runListAction({
        publish: (force) => publishMuteList(ndk, 'add', event.pubkey, force ? { force } : undefined),
        confirm,
        revert: () => { void removeMute(selfPubkey, event.pubkey); },
        onError: showMessage,
      });
    }
  }, [event.pubkey, isMuted, ndk, selfPubkey, confirm, showMessage]);

  const handlePinToggle = useCallback(async () => {
    if (!selfPubkey) return;
    setMenuOpen(false);
    setActionError('');
    if (isPinned) {
      await removePin(selfPubkey, event.id);
      if (ndk) await runListAction({
        publish: (force) => publishPinList(ndk, 'remove', event.id, force ? { force } : undefined),
        confirm,
        revert: () => { void addPin(selfPubkey, event.id); },
        onError: setActionError,
      });
    } else {
      await addPin(selfPubkey, event.id);
      if (ndk) await runListAction({
        publish: (force) => publishPinList(ndk, 'add', event.id, force ? { force } : undefined),
        confirm,
        revert: () => { void removePin(selfPubkey, event.id); },
        onError: setActionError,
      });
    }
  }, [event.id, isPinned, ndk, selfPubkey, confirm]);

  const handleCopyId = useCallback(async () => {
    setMenuOpen(false);
    await navigator.clipboard.writeText(nip19.noteEncode(event.id));
  }, [event.id]);

  const requestDeletion = useCallback(async () => {
    if (!ndk || !selfPubkey) throw new Error('locked');
    await publishDeletion(ndk, event.id, event.kind ?? 1, relaysHolding(ndk, event), addressOf(event));
    await addDeletedNote(selfPubkey, event.id);
  }, [ndk, selfPubkey, event]);

  const handleDelete = useCallback(async () => {
    setMenuOpen(false);
    setConfirmDelete(false);
    setDeleted(true);
    await requestDeletion().catch(() => { setDeleted(false); setActionError('Could not delete post'); });
  }, [requestDeletion]);

  const deleteOldVersion = useCallback(async () => {
    setOldRemains(false);
    await requestDeletion().catch(() => setOldRemains(true));
  }, [requestDeletion]);

  // The old post goes only after the new one is out, and the new one stays where the old one was: same thread, same tags
  const handleRewrite = useCallback(async (text: string) => {
    if (!ndk) throw new Error('locked');
    setNewVersion(await publishNote(ndk, text, event.tags.map(t => [...t])));
    setRewriting(false);
    await deleteOldVersion();
  }, [ndk, event, deleteOldVersion]);

  const handleLightboxRepost = useCallback(async () => {
    if (!ndk || reposted) return;
    setReposted(true);
    try { await publishRepost(ndk, event); } catch { setReposted(false); }
  }, [ndk, reposted, event]);

  if (newVersion) {
    return (
      <p className="flex items-center gap-3 px-4 py-3 border-b border-zinc-100 dark:border-zinc-800 text-xs text-zinc-500">
        <span className="flex-1">{oldRemains ? 'The new version is published, but the old post could not be deleted.' : 'The new version is published.'}</span>
        {oldRemains && <button onClick={() => void deleteOldVersion()} className="text-accent hover:underline">Try again</button>}
        <button onClick={() => push({ view: 'thread', event: newVersion })} className="text-accent hover:underline">Open it</button>
      </p>
    );
  }
  if (deleted || stats.deleted || deletedNotes.has(event.id)) {
    return showDeleted ? <p className="px-4 py-3 text-xs italic text-zinc-400">This post was deleted by its author.</p> : null;
  }

  const totalLikes = stats.likes + (likedNow && !stats.mine.liked ? 1 : 0);
  const totalReposts = stats.reposts + (repostedNow && !stats.mine.reposted ? 1 : 0);

  return (
    <NearContext.Provider value={near}>
    <article
      ref={cardRef}
      className="px-4 py-3 border-b border-zinc-100 dark:border-zinc-800 hover:bg-zinc-50 dark:hover:bg-zinc-900/50 transition-colors cursor-pointer"
      onClick={goThread}
    >
      {pinned && (
        <div className="flex items-center gap-1 text-xs text-zinc-400 mb-1 ml-12">
          <IconPin size={11} /> Pinned
        </div>
      )}
      <div className="flex gap-3">
        <span className="relative h-9 w-9 shrink-0">
          <Avatar pubkey={event.pubkey} name={name} picture={picture} onClick={goProfile} />
          <MakerRing pubkey={event.pubkey} />
        </span>
        <div className="flex-1 min-w-0 space-y-1">
          <div className="flex items-center gap-2">
            <button onClick={e => { e.stopPropagation(); goProfile(); }}
              className="text-sm font-medium truncate hover:underline text-left focus:outline-none">{display}</button>
            <MakerMark pubkey={event.pubkey} />
            {verified && !hasOwnMark(event.pubkey) && <IconRosetteDiscountCheckFilled size={14} className="text-accent shrink-0" aria-label="NIP-05 verified" />}
            <BadgeMark pubkey={event.pubkey} />
            <span title={exactTime(ts)} className="text-xs text-zinc-400 shrink-0 ml-auto">{relativeTime(ts)}</span>
          </div>

          {page && (
            <a href={page} target="_blank" rel="noopener noreferrer" title={page} onClick={e => e.stopPropagation()}
              className="block text-xs text-zinc-400 truncate hover:text-accent hover:underline">{event.kind === HIGHLIGHT_KIND ? 'From' : 'About'} {shortAddress(page)}</a>
          )}

          {rewriting ? (
            <RewriteNote text={event.content} onPublish={handleRewrite} onCancel={() => setRewriting(false)} />
          ) : contentWarning && !cwRevealed ? (
            <div className="rounded-lg border border-amber-200 dark:border-amber-800 bg-amber-50 dark:bg-amber-900/20 px-3 py-2 space-y-1">
              <div className="flex items-center gap-1.5 text-amber-600 dark:text-amber-400 text-xs font-medium">
                <IconAlertTriangle size={13} />
                Content warning{contentWarning.reason ? `: ${contentWarning.reason}` : ''}
              </div>
              <button onClick={e => { e.stopPropagation(); setCwRevealed(true); }}
                className="text-xs text-accent hover:underline">Show anyway</button>
            </div>
          ) : (
            <PostBody event={event} onImageClick={openPictures} />
          )}

          {opened && <p className="text-xs text-zinc-400 pt-1">{exactTime(ts)}</p>}

          <div className="flex items-center gap-4 pt-1">
            <button onClick={e => { e.stopPropagation(); goThread(); }}
              title={stats.answers > 0 ? `Open the ${stats.answers === 1 ? 'answer' : `${stats.answers.toLocaleString()} answers`}` : 'Reply'}
              className={`flex items-center gap-1.5 transition-colors ${stats.mine.answered ? 'text-accent' : 'text-zinc-400 hover:text-accent'}`} aria-label="Reply">
              <IconMessageCircle size={15} /><StatCount n={stats.answers} />
            </button>
            <RepostButton count={totalReposts} reposted={reposted} onRepost={() => void handleRepost()} onQuote={quote && (() => quote(event))} />
            <button onClick={handleLike}
              className={`flex items-center gap-1.5 transition-colors ${liked ? 'text-red-500' : 'text-zinc-400 hover:text-red-500'}`} aria-label="Like">
              <IconHeart size={15} fill={liked ? 'currentColor' : 'none'} /><StatCount n={totalLikes} />
            </button>
            <button onClick={e => { e.stopPropagation(); setZapOpen(true); }}
              className={`flex items-center gap-1.5 transition-colors ${stats.mine.zapped ? 'text-zap' : 'text-zinc-400 hover:text-zap'}`} aria-label="Zap">
              <IconBolt size={15} fill={stats.mine.zapped ? 'currentColor' : 'none'} /><StatCount n={stats.zaps} />
            </button>
            <button onClick={handleBookmark}
              className={`flex items-center gap-1 transition-colors ${isBookmarked ? 'text-accent' : 'text-zinc-400 hover:text-accent'}`} aria-label="Bookmark">
              {isBookmarked ? <IconBookmarkFilled size={15} /> : <IconBookmark size={15} />}
            </button>
            <div className="relative ml-auto">
              <button onClick={e => { e.stopPropagation(); setMenuOpen(o => !o); }}
                className="text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-300 transition-colors" aria-label="More options">
                <IconDots size={15} />
              </button>
              {menuOpen && (
                <>
                  <div className="fixed inset-0 z-40" onClick={e => { e.stopPropagation(); setMenuOpen(false); setConfirmDelete(false); }} />
                  <div className="absolute right-0 top-full mt-1 w-52 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 rounded-lg shadow-lg py-1 z-50">
                    <p onClick={e => e.stopPropagation()} className="px-3 pt-1 pb-1.5 mb-1 text-[11px] text-zinc-400 border-b border-zinc-100 dark:border-zinc-800 cursor-default">{exactTime(ts)}</p>
                    {!isSelfNote && (
                      <button onClick={e => { e.stopPropagation(); void handleMuteToggle(); }}
                        className="w-full text-left px-3 py-1.5 text-xs hover:bg-zinc-50 dark:hover:bg-zinc-800 transition-colors">
                        {isMuted ? 'Unmute user' : 'Mute user'}
                      </button>
                    )}
                    {isSelfNote && (
                      <button onClick={e => { e.stopPropagation(); void handlePinToggle(); }}
                        className="w-full text-left px-3 py-1.5 text-xs hover:bg-zinc-50 dark:hover:bg-zinc-800 transition-colors flex items-center gap-2">
                        <IconPin size={12} />
                        {isPinned ? 'Unpin from profile' : 'Pin to profile'}
                      </button>
                    )}
                    {isSelfNote && event.kind === 1 && (
                      <button onClick={e => { e.stopPropagation(); setMenuOpen(false); setRewriting(true); }}
                        className="w-full text-left px-3 py-1.5 text-xs hover:bg-zinc-50 dark:hover:bg-zinc-800 transition-colors flex items-center gap-2">
                        <IconPencil size={12} />
                        Delete and rewrite
                      </button>
                    )}
                    {isSelfNote && (
                      confirmDelete ? (
                        <div className="px-3 py-1.5 text-xs flex items-center gap-2" onClick={e => e.stopPropagation()}>
                          <span className="flex-1 text-red-500">Delete?<span className="block text-[10px] text-zinc-400">Some relays and apps may keep a copy.</span></span>
                          <button onClick={e => { e.stopPropagation(); void handleDelete(); }}
                            className="text-red-500 hover:text-red-600 font-medium">Yes</button>
                          <button onClick={e => { e.stopPropagation(); setConfirmDelete(false); }}
                            className="text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-300">No</button>
                        </div>
                      ) : (
                        <button onClick={e => { e.stopPropagation(); setConfirmDelete(true); }}
                          className="w-full text-left px-3 py-1.5 text-xs text-red-500 hover:bg-zinc-50 dark:hover:bg-zinc-800 transition-colors flex items-center gap-2">
                          <IconTrash size={12} />
                          Delete note
                        </button>
                      )
                    )}
                    <button onClick={e => { e.stopPropagation(); void handleCopyId(); }}
                      className="w-full text-left px-3 py-1.5 text-xs hover:bg-zinc-50 dark:hover:bg-zinc-800 transition-colors">
                      Copy note ID
                    </button>
                    {session.status === 'unlocked' && (
                      <button onClick={e => { e.stopPropagation(); setMenuOpen(false); push({ view: 'write-to', post: event }); }}
                        className="w-full text-left px-3 py-1.5 text-xs hover:bg-zinc-50 dark:hover:bg-zinc-800 transition-colors flex items-center gap-2">
                        <IconMailForward size={12} />
                        Send in a private message
                      </button>
                    )}
                    {session.status === 'unlocked' && (
                      <button onClick={e => { e.stopPropagation(); setMenuOpen(false); push({ view: 'conversation', people: [selfPubkey], post: event }); }}
                        className="w-full text-left px-3 py-1.5 text-xs hover:bg-zinc-50 dark:hover:bg-zinc-800 transition-colors flex items-center gap-2">
                        <IconNotes size={12} />
                        Save to your notes
                      </button>
                    )}
                    <a
                      href={`https://njump.me/${nip19.neventEncode({ id: event.id, author: event.pubkey })}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={e => { e.stopPropagation(); setMenuOpen(false); }}
                      className="block w-full text-left px-3 py-1.5 text-xs hover:bg-zinc-50 dark:hover:bg-zinc-800 transition-colors"
                    >
                      Share on njump.me
                    </a>
                  </div>
                </>
              )}
            </div>
          </div>
        </div>
      </div>
      {actionError && (
        <p className="px-3 py-1 text-xs text-red-500" onClick={e => { e.stopPropagation(); setActionError(''); }}>
          {actionError}
        </p>
      )}
      {zapOpen && <ZapModal event={event} onClose={() => setZapOpen(false)} />}
      {lightbox && <Lightbox {...lightbox} onClose={closePictures} onRepost={() => void handleLightboxRepost()} />}
    </article>
    </NearContext.Provider>
  );
}
