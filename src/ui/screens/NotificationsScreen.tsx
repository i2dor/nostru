import { useEffect, useMemo, useState } from 'react';
import { verifyEvent } from 'nostr-tools';
import { IconAward, IconBell, IconHeart, IconRepeat, IconBolt, IconAt } from '@tabler/icons-react';
import { NDKSubscriptionCacheUsage, type NDKEvent } from '@nostr-dev-kit/ndk';
import { useAccount } from '../context/AccountContext';
import { useFeed, useProfile, useBlocks } from '../feed/hooks';
import { useTold } from '../feed/useTold';
import { encodePubkey, truncateNpub } from '../../core/keys';
import { COMMENT_KIND } from '../../core/events/nip22';
import { pageOf } from '../../core/pages/comments';
import { shortAddress } from '../../core/pages/address';
import { usePageNews } from '../pages/hooks';
import { getReceiptKey, readReceipt, saveReceiptKey, type Receipt } from '../../core/events/receipt';
import { satsText } from '../../core/wallet/invoice';
import { useReceiptKeyState } from '../live/useLive';
import { quotes } from '../../core/events/quote';
import { setShown } from '../../core/notify/known';
import { lookForNews } from '../../core/notify/look';
import { exactTime, isAhead, relativeTime } from '../../core/time';
import { useNav } from '../context/NavContext';
import { MAKER } from '../../core/feed/maker';
import { AWARD_KIND, badgeById, readAward } from '../../core/badges/badges';
import { Guard } from '../components/Guard';

function notificationIcon(kind: number) {
  if (kind === AWARD_KIND) return <IconAward size={14} className="text-accent" />;
  if (kind === 7) return <IconHeart size={14} className="text-red-400" />;
  if (kind === 6 || kind === 16) return <IconRepeat size={14} className="text-green-400" />;
  if (kind === 9735) return <IconBolt size={14} className="text-zap" />;
  return <IconAt size={14} className="text-accent" />;
}

function notificationLabel(event: NDKEvent): string {
  const kind = event.kind ?? 1;
  if (kind === AWARD_KIND) return `gave you a badge: ${badgeById(readAward(event)?.badge ?? '')?.name ?? ''}`;
  if (kind === 7) return 'reacted';
  if (kind === 6 || kind === 16) return 'reposted';
  if (kind === COMMENT_KIND) return 'commented';
  if (kind === 9735) return 'zapped';
  return 'mentioned you';
}

// The key of the user's own wallet service: what it answered now, or else what is kept from the last time
function useOwnReceiptKey(me: string): string | null {
  const { known, key } = useReceiptKeyState(me, me !== '');
  const [kept, setKept] = useState<string | null>(null);
  useEffect(() => {
    if (!me) return;
    if (known && key) void saveReceiptKey(me, key);
    else void getReceiptKey(me).then(setKept);
  }, [me, known, key]);
  return key ?? kept;
}

function NotificationRow({ event, myPubkey, zap, onPage, canCheck }: { event: NDKEvent; myPubkey: string; zap?: Receipt; onPage?: boolean; canCheck: boolean }) {
  const { push } = useNav();
  const from = zap?.by ?? event.pubkey; // a wallet service writes the receipt of a zap, not whoever sent it
  const profile = useProfile(from, false, true); // anyone can stand here
  const display = profile?.displayName ?? profile?.name ?? truncateNpub(encodePubkey(from));
  const kind = event.kind ?? 1;

  const handleClick = () => {
    if (kind === AWARD_KIND) {
      push({ view: 'profile', pubkey: myPubkey });
    } else if (kind === 1 || kind === COMMENT_KIND) {
      push({ view: 'thread', event });
    } else {
      const targetId = event.tags.find(t => t[0] === 'e')?.[1];
      if (targetId) push({ view: 'event-ref', eventId: targetId });
      else push({ view: 'profile', pubkey: from });
    }
  };

  return (
    <div
      onClick={handleClick}
      className="w-full cursor-pointer flex items-start gap-3 px-4 py-3 hover:bg-zinc-50 dark:hover:bg-zinc-900/50 transition-colors border-b border-zinc-100 dark:border-zinc-800 text-left"
    >
      <div className="mt-0.5 shrink-0">{notificationIcon(kind)}</div>
      <div className="flex-1 min-w-0 space-y-0.5">
        <p className="text-sm">
          <button type="button" onClick={e => { e.stopPropagation(); push({ view: 'profile', pubkey: from }); }} className="font-medium hover:underline">{display}</button>{' '}
          <button type="button" onClick={e => { e.stopPropagation(); handleClick(); }} className="text-zinc-500">{zap ? `zapped you ${satsText(zap.msats)}` : kind === 1 && quotes(event, myPubkey) ? 'quoted you' : onPage ? `also wrote on ${shortAddress(pageOf(event) ?? '').split('/')[0]}, where you commented` : notificationLabel(event)}</button>
        </p>
        {zap && !zap.sure && <p className="text-xs text-amber-600 dark:text-amber-400">{canCheck ? 'Your Lightning address did not confirm it.' : 'Nostru could not ask your Lightning address about it.'} Look in your wallet.</p>}
        {zap?.words && <p className="truncate text-xs text-zinc-400">{zap.words}</p>}
        {event.content && !zap && kind !== 6 && kind !== 16 && ( // a repost carries the whole post as code
          <p className="text-xs text-zinc-400 truncate">{event.content}</p>
        )}
      </div>
      {event.created_at && <span title={exactTime(event.created_at)} className="text-xs text-zinc-400 shrink-0">{relativeTime(event.created_at)}</span>}
    </div>
  );
}

export function NotificationsScreen({ seen }: { seen: boolean }) {
  const { session } = useAccount();
  const myPubkey = session.status === 'unlocked' || session.status === 'locked'
    ? session.account.pubkey
    : '';
  const blocks = useBlocks();
  const [since] = useState(() => Math.floor(Date.now() / 1000) - 86400 * 30); // last 30 days
  const { events: heard, eose } = useFeed(
    { kinds: [1, 6, 7, 16, COMMENT_KIND, 9735] as number[], '#p': [myPubkey], since, limit: 100 },
    !!myPubkey,
    { cacheUsage: NDKSubscriptionCacheUsage.ONLY_RELAY },
  );
  const told = useTold(myPubkey);
  const raw = useMemo(() => [...heard, ...told.filter(ev => !heard.some(other => other.id === ev.id))], [heard, told]);
  // Only the maker of Nostru gives its badges, so nobody else is asked about them
  const { events: awards } = useFeed({ kinds: [AWARD_KIND] as number[], authors: [MAKER], '#p': [myPubkey], since, limit: 20 }, !!myPubkey, { cacheUsage: NDKSubscriptionCacheUsage.ONLY_RELAY });
  const receiptKey = useOwnReceiptKey(myPubkey);
  const zaps = useMemo(() => new Map(raw.filter(ev => ev.kind === 9735).flatMap(ev => {
    const zap = readReceipt(ev, myPubkey, receiptKey, verifyEvent);
    return zap ? [[ev.id, zap] as const] : [];
  })), [raw, myPubkey, receiptKey]);
  const onPages = usePageNews(myPubkey);
  const pageNews = useMemo(() => new Set(onPages.map(ev => ev.id)), [onPages]);
  const events = [...raw, ...awards.filter(readAward), ...onPages.filter(ev => !raw.some(other => other.id === ev.id))].filter(ev => (ev.kind !== 9735 || zaps.has(ev.id)) && !blocks.has(zaps.get(ev.id)?.by ?? ev.pubkey) && !isAhead(ev.created_at))
    .sort((a, b) => (b.created_at ?? 0) - (a.created_at ?? 0));

  // This screen hears everything also while another one is open, so the number on the bell need not wait
  useEffect(() => { if (myPubkey) lookForNews(); }, [myPubkey, heard.length]);
  const ids = [...raw, ...onPages].sort((a, b) => (b.created_at ?? 0) - (a.created_at ?? 0)).map(ev => ev.id).join();
  useEffect(() => { if (seen && myPubkey && ids) void setShown(myPubkey, ids.split(',')); }, [seen, myPubkey, ids]);

  if (!myPubkey) return null;

  if (!eose && events.length === 0) {
    return (
      <div className="flex items-center justify-center h-full">
        <div className="w-5 h-5 rounded-full border-2 border-accent border-t-transparent animate-spin" />
      </div>
    );
  }

  if (events.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center h-full gap-2 text-zinc-400">
        <IconBell size={32} strokeWidth={1.5} />
        <p className="text-sm">No notifications yet</p>
      </div>
    );
  }

  return (
    <div className="flex flex-col h-full overflow-y-auto">
      {events.map(ev => <Guard key={ev.id} small what="This notification"><NotificationRow event={ev} myPubkey={myPubkey} zap={zaps.get(ev.id)} onPage={pageNews.has(ev.id)} canCheck={receiptKey !== null} /></Guard>)}
    </div>
  );
}
