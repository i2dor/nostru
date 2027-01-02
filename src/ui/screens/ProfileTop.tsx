import { useEffect, useRef, useState, type ReactNode } from 'react';
import {
  IconAt, IconAward, IconBan, IconBolt, IconCheck, IconCopy, IconCurrencyBitcoin, IconDots, IconEyeOff, IconLink, IconMail, IconPencil, IconQrcode, IconSpeakerphone,
  IconRosetteDiscountCheckFilled, IconWallet, IconWorld, IconX,
} from '@tabler/icons-react';
import QRCode from 'qrcode';
import { nip19 } from 'nostr-tools';
import type { NDKUserProfile } from '@nostr-dev-kit/ndk';
import { encodePubkey, truncateNpub } from '../../core/keys';
import { isSpAddress } from '../../core/nsp';
import { hasOwnMark, isMaker } from '../../core/feed/maker';
import { lightningCode } from '../../core/wallet/lnurl';
import { PAY_TYPES, payCode, payName, type PayTarget } from '../../core/pay/targets';
import { usePayTargets } from '../wallet/usePayTargets';
import { pasteCheck } from '../../core/pay/ends';
import { useShowMessage } from '../context/ListActionContext';
import { useNav } from '../context/NavContext';
import { useProfile } from '../feed/hooks';
import type { Following } from '../feed/useFollowing';
import type { FollowerCount } from '../feed/useFollowers';
import { Lightbox } from '../components/Lightbox';
import { BadgeRow } from '../badges/Badges';
import { ProfileStatus } from '../status/Status';
import { MakerMark, MakerPill, MakerRing } from '../components/MakerBadge';
import { ChatText } from '../components/NoteCard';
import { Button, Label } from '../components/parts';

const WAYS = 4; // to pay someone, in sight before a click
const SQUARE = 'h-8 w-8 shrink-0 !px-0';

// The picture at the top. Three times as wide as high, the shape that people cut it to, however wide the window is:
// where that would take too much of the screen, it keeps its shape in the middle and its own colors fill the sides.
function Banner({ url, onOpen }: { url?: string; onOpen: (url: string) => void }) {
  const [gone, setGone] = useState(false);
  if (!url || gone) return <div className="h-24 w-full bg-gradient-to-br from-accent/60 via-accent/25 to-accent/5" />;
  return (
    <button type="button" onClick={() => onOpen(url)} aria-label="Show the banner larger" className="relative block aspect-[3/1] max-h-[40vh] w-full cursor-zoom-in overflow-hidden bg-zinc-200 dark:bg-zinc-800">
      <img src={url} alt="" aria-hidden className="absolute inset-0 h-full w-full scale-110 object-cover opacity-50 blur-xl" />
      <img src={url} alt="" onError={() => setGone(true)} className="absolute left-1/2 top-0 aspect-[3/1] h-full max-w-none -translate-x-1/2 object-cover" />
    </button>
  );
}

function Face({ pubkey, name, picture, className, onOpen }: { pubkey: string; name?: string; picture?: string; className: string; onOpen: () => void }) {
  const [gone, setGone] = useState(false);
  const shown = !!picture && !gone;
  return (
    <button type="button" onClick={onOpen} title={name} aria-label={name ?? 'Profile picture'}
      className={`flex shrink-0 items-center justify-center overflow-hidden rounded-full border-white bg-white font-medium text-white dark:border-zinc-950 dark:bg-zinc-950 ${className}`}
      style={shown ? undefined : { backgroundColor: `hsl(${parseInt(pubkey.slice(0, 4), 16) % 360} 60% 45%)` }}>
      {shown ? <img src={picture} alt="" loading="lazy" className="h-full w-full object-cover" onError={() => setGone(true)} /> : (name ?? pubkey).slice(0, 2).toUpperCase()}
    </button>
  );
}

function SmallFace({ pubkey }: { pubkey: string }) {
  const { push } = useNav();
  const profile = useProfile(pubkey);
  return (
    <Face pubkey={pubkey} name={profile?.displayName ?? profile?.name} picture={profile?.picture} className="-ml-1.5 h-6 w-6 border-2 text-[9px] first:ml-0"
      onOpen={() => push({ view: 'profile', pubkey })} />
  );
}

// People also write their page without https://
function pageOf(text: string | undefined): string | null {
  const trimmed = text?.trim();
  if (!trimmed) return null;
  try {
    const url = new URL(/^[a-z][a-z0-9+.-]*:/i.test(trimmed) ? trimmed : `https://${trimmed}`);
    return /^https?:$/.test(url.protocol) ? url.href : null;
  } catch {
    return null;
  }
}

function useCopied(): [string | null, (what: string, text: string) => void] {
  const say = useShowMessage();
  const [copied, setCopied] = useState<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>();
  useEffect(() => () => clearTimeout(timer.current), []);
  return [copied, (what, text) => {
    navigator.clipboard.writeText(text).then(() => {
      setCopied(what);
      if (pasteCheck(text)) say(pasteCheck(text), true);
      clearTimeout(timer.current);
      timer.current = setTimeout(() => setCopied(null), 1500);
    }).catch(() => { /* the browser did not allow it */ });
  }];
}

interface Code { id: string; label: string; icon: ReactNode; text: string; code: string; about: string }

// What others can scan: where to find this person, and where to pay them
// onAdd: only on the user's own profile
function QrCard({ codes, first, onClose, onAdd }: { codes: Code[]; first: string; onClose: () => void; onAdd?: () => void }) {
  const [id, setId] = useState(first);
  const [picture, setPicture] = useState('');
  const [copied, copy] = useCopied();
  const now = codes.find(c => c.id === id) ?? codes[0];
  useEffect(() => {
    let gone = false;
    setPicture('');
    QRCode.toDataURL(now.code, { width: 560, margin: 2, color: { dark: '#18181b', light: '#ffffff' } }).then(url => { if (!gone) setPicture(url); }).catch(() => {});
    return () => { gone = true; };
  }, [now.code]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4" onClick={onClose}>
      <div role="dialog" aria-label="QR codes" className="max-h-full w-full max-w-xs space-y-4 overflow-y-auto rounded-2xl bg-white p-5 shadow-xl dark:bg-zinc-900" onClick={e => e.stopPropagation()}>
        <div className="flex items-start gap-1">
          <div className="flex min-w-0 flex-1 flex-wrap gap-1">
            {codes.map(c => (
              <button key={c.id} type="button" onClick={() => setId(c.id)} aria-pressed={c.id === now.id}
                className={`flex flex-1 items-center justify-center gap-1 whitespace-nowrap rounded-full px-2 py-1.5 text-xs font-medium transition-colors ${c.id === now.id ? 'bg-accent text-white' : 'text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800'}`}>
                {c.icon} {c.label}
              </button>
            ))}
          </div>
          <button type="button" onClick={onClose} aria-label="Close" className="ml-1 mt-1.5 shrink-0 text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200"><IconX size={16} /></button>
        </div>
        <div className="mx-auto aspect-square w-full max-w-[15rem] overflow-hidden rounded-xl bg-white">
          {picture && <img src={picture} alt={`QR code: ${now.label}`} className="h-full w-full" />}
        </div>
        <button type="button" onClick={() => copy(now.id, now.text)} title="Copy" className="flex w-full items-center justify-center gap-1.5 text-xs text-zinc-600 hover:text-accent dark:text-zinc-300">
          <span className="min-w-0 break-all text-center font-mono">{now.text}</span>
          {copied === now.id ? <IconCheck size={14} className="shrink-0 text-green-500" /> : <IconCopy size={14} className="shrink-0" />}
        </button>
        <p className="text-center text-[11px] leading-snug text-zinc-400">{now.about}</p>
        {onAdd && <button type="button" onClick={onAdd} className="flex w-full items-center justify-center gap-1.5 text-xs text-accent hover:underline"><IconWallet size={13} /> Add Bitcoin, Monero, PayPal and others</button>}
      </div>
    </div>
  );
}

// One line of what is known about someone. A click copies it.
function CopyLine({ icon, text, shown, title, onQr, copied, onCopy }: { icon: ReactNode; text: string; shown?: string; title: string; onQr?: () => void; copied: boolean; onCopy: () => void }) {
  return (
    <div className="flex items-center gap-2 text-xs text-zinc-500">
      <button type="button" onClick={onCopy} title={title} aria-label={`${title}: ${text}`} className="flex min-w-0 items-center gap-1.5 hover:text-accent">
        <span className="shrink-0">{icon}</span>
        <span className="truncate">{shown ?? text}</span>
        {copied ? <IconCheck size={12} className="shrink-0 text-green-500" /> : <IconCopy size={12} className="shrink-0 opacity-60" />}
      </button>
      {onQr && <button type="button" onClick={onQr} title="Show the QR code" aria-label="Show the QR code" className="shrink-0 hover:text-accent"><IconQrcode size={14} /></button>}
    </div>
  );
}

export interface ProfileTopProps {
  pubkey: string;
  profile: NDKUserProfile | null | undefined;
  verified: boolean;
  isSelf: boolean;
  me: string;
  following: Following;
  follows: string[] | null;      // whom this person follows
  followers: FollowerCount;
  spAddress: string | null;
  muted: boolean;
  blocked: boolean;
  busy: { mute: boolean; block: boolean; edit: boolean };
  onMute: () => void;
  onBlock: () => void;
  onZap: () => void;
  onEdit: () => void;
  editor?: ReactNode;            // in place of what the profile says, while it is edited
  notice?: ReactNode;
}

// The top of a profile: the banner with the picture on it, who it is, and what one can do
export function ProfileTop({ pubkey, profile, verified, isSelf, me, following, follows, followers, spAddress, muted, blocked, busy, onMute, onBlock, onZap, onEdit, editor, notice }: ProfileTopProps) {
  const { push } = useNav();
  const [large, setLarge] = useState<string | null>(null); // the banner or the picture, on the whole screen
  const [qr, setQr] = useState<string | null>(null);
  const [menu, setMenu] = useState(false);
  const [copied, copy] = useCopied();

  const valid = pubkey.length === 64;
  const npub = valid ? encodePubkey(pubkey) : pubkey;
  const name = profile?.displayName ?? profile?.name ?? (valid ? truncateNpub(npub) : pubkey.slice(0, 12));
  const website = pageOf(profile?.website);
  const lightning = profile?.lud16?.trim() || null;
  const code = lightning && lightningCode(lightning);
  const sp = spAddress && isSpAddress(spAddress) ? spAddress : null; // only one that its owner published
  // What stands above already is not said twice
  const others = usePayTargets(pubkey, isSelf).filter(({ type, address }) => !(type === 'lightning' && address.toLowerCase() === lightning?.toLowerCase()) && !(type === 'bip352' && address === sp));
  const idOf = ({ type, address }: PayTarget) => `${type} ${address}`;
  const codes: Code[] = [
    { id: 'nostr', label: 'Nostr', icon: <IconAt size={13} />, text: npub, code: `nostr:${npub}`, about: 'Scan it with a Nostr app to open this profile.' },
    ...(lightning && code ? [{ id: 'lightning', label: 'Lightning', icon: <IconBolt size={13} />, text: lightning, code, about: 'Scan it with a Lightning wallet to send sats.' }] : []),
    ...(sp ? [{ id: 'sp', label: 'Silent', icon: <IconCurrencyBitcoin size={13} />, text: sp, code: sp, about: 'A Silent Payments address, for a Bitcoin wallet that can send to one.' }] : []),
    ...others.map((target): Code => {
      const name = payName(target.type);
      const same = others.filter(other => other.type === target.type);
      return {
        id: idOf(target), label: same.length > 1 ? `${name} ${same.indexOf(target) + 1}` : name, icon: <IconWallet size={13} />, text: target.address, code: payCode(target),
        about: PAY_TYPES[target.type]?.page ? `Opens the page of this person at ${name}.` : `For a wallet that knows ${name}. The owner of this profile put it here.`,
      };
    }),
  ];
  const [allWays, setAllWays] = useState(false);
  const shortOf = (address: string) => (address.length > 30 ? `${address.slice(0, 14)}...${address.slice(-8)}` : address);
  const followsMe = !isSelf && !!me && !!follows?.includes(me);

  const inMenu = (icon: ReactNode, label: string, act: () => void, off = false) => (
    <button type="button" role="menuitem" disabled={off} onClick={() => { act(); setMenu(false); }}
      className="flex w-full items-center gap-2 px-3 py-2 text-left text-xs text-zinc-600 hover:bg-zinc-50 disabled:opacity-50 dark:text-zinc-300 dark:hover:bg-zinc-800">{icon} {label}</button>
  );
  const count = (n: number | null, label: string, open: (() => void) | null, hint?: string) => (
    <button type="button" disabled={!open} title={hint} onClick={open ?? undefined} className="hover:underline disabled:no-underline">
      <span className="font-semibold text-zinc-900 dark:text-zinc-100">{n === null ? '-' : n.toLocaleString()}</span> <span className="text-zinc-500">{label}</span>
    </button>
  );
  const { total, known, faces, relays } = followers;
  const openFollowers = () => push({ view: 'followers', pubkey, relays, total });
  const openKnown = () => push({ view: 'followers', pubkey, relays, total: known, among: following.follows?.filter(p => p !== pubkey && p !== me) ?? [] });

  return (
    <div>
      <Banner key={profile?.banner} url={profile?.banner} onOpen={setLarge} />
      {large && <Lightbox pictures={[{ urls: [large] }]} at={0} onClose={() => setLarge(null)} />}
      {qr && <QrCard codes={codes} first={qr} onClose={() => setQr(null)} onAdd={isSelf ? () => { setQr(null); push({ view: 'pay-targets' }); } : undefined} />}

      <div className="px-4 pb-4">
        <div className="flex items-start justify-between gap-2">
          <div className="relative -mt-12 h-24 w-24 shrink-0">
            <Face key={profile?.picture} pubkey={pubkey} name={profile?.displayName ?? profile?.name} picture={profile?.picture} className={`h-24 w-24 border-4 text-2xl ${profile?.picture ? 'cursor-zoom-in' : 'cursor-default'}`}
              onOpen={() => { if (profile?.picture) setLarge(profile.picture); }} />
            <MakerRing pubkey={pubkey} />
          </div>
          <div className="relative flex min-w-0 flex-1 flex-wrap items-center justify-end gap-1.5 pt-3">
            <>
              <Button onClick={() => setMenu(m => !m)} aria-label="More" title="More" aria-expanded={menu} className={SQUARE}><IconDots size={16} /></Button>
              {menu && (
                <>
                  <div className="fixed inset-0 z-40" onClick={() => setMenu(false)} />
                  <div role="menu" className="absolute right-0 top-full z-50 mt-1 w-52 rounded-lg border border-zinc-200 bg-white py-1 shadow-lg dark:border-zinc-700 dark:bg-zinc-900">
                    {inMenu(<IconCopy size={14} />, 'Copy npub', () => copy('npub', npub))}
                    {valid && inMenu(<IconCopy size={14} />, 'Copy nprofile (with relays)', () => copy('npub', nip19.nprofileEncode({ pubkey, relays: ['wss://relay.damus.io', 'wss://nos.lol'] })))}
                    {valid && inMenu(<IconLink size={14} />, 'Copy a link for everyone', () => copy('npub', `https://njump.me/${npub}`))}
                    {isSelf && isMaker(pubkey) && inMenu(<IconAward size={14} />, 'Give badges', () => push({ view: 'give-badges' }))}
                    {isSelf && isMaker(pubkey) && inMenu(<IconSpeakerphone size={14} />, 'Tell about this version', () => push({ view: 'tell-release' }))}
                    {!isSelf && inMenu(<IconEyeOff size={14} />, muted ? 'Unmute' : 'Mute', onMute, busy.mute)}
                    {!isSelf && inMenu(<IconBan size={14} />, blocked ? 'Unblock' : 'Block', onBlock, busy.block)}
                  </div>
                </>
              )}
            </>
            <Button onClick={() => setQr('nostr')} aria-label="QR codes" title="QR codes" className={SQUARE}><IconQrcode size={16} /></Button>
            {!isSelf && (
              <>
                {profile?.lud16 && <Button onClick={onZap} aria-label="Zap" title="Zap" className={`${SQUARE} hover:!text-zap`}><IconBolt size={16} /></Button>}
                <Button onClick={() => push({ view: 'conversation', people: [pubkey] })} aria-label="Private message" title="Private message" className={SQUARE}><IconMail size={16} /></Button>
                {following.uncertain
                  ? <Button onClick={following.retry} title="Too few relays answered to know whether you follow them" className="h-8">Retry</Button>
                  : (
                    <Button look={following.isFollowing ? 'plain' : 'main'} onClick={() => void following.toggle()} disabled={following.busy || following.isFollowing === null}
                      className={`h-8 px-4 ${following.isFollowing ? 'hover:!border-red-400 hover:!text-red-500' : ''}`}>
                      {following.isFollowing ? 'Following' : 'Follow'}
                    </Button>
                  )}
              </>
            )}
            {isSelf && !editor && <Button onClick={onEdit} disabled={busy.edit} className="h-8"><IconPencil size={14} /> {busy.edit ? 'One moment...' : 'Edit profile'}</Button>}
          </div>
        </div>
        {notice}

        {editor ? <div className="pt-3">{editor}</div> : (
          <div className="space-y-2.5 pt-2">
            <div>
              <h1 className="flex flex-wrap items-center gap-x-1.5 gap-y-1 text-lg font-bold leading-tight">
                <span className="min-w-0 break-words">{name}</span>
                <MakerMark pubkey={pubkey} size={18} />
                <MakerPill pubkey={pubkey} />
                {verified && !hasOwnMark(pubkey) && <IconRosetteDiscountCheckFilled size={18} className="shrink-0 text-accent" aria-label="NIP-05 verified" />}
                {followsMe && <Label>Follows you</Label>}
                {muted && <Label>Muted</Label>}
                {blocked && <Label>Blocked</Label>}
              </h1>
              {profile?.nip05 && <p className="break-all text-xs text-zinc-500">{profile.nip05.replace(/^_@/, '')}</p>}
              <BadgeRow pubkey={pubkey} isSelf={isSelf} />
            </div>
            {valid && !muted && !blocked && <ProfileStatus key={pubkey} pubkey={pubkey} isSelf={isSelf} />}
            {profile?.about && <div className="whitespace-pre-line break-words text-sm leading-relaxed text-zinc-700 dark:text-zinc-300"><ChatText content={profile.about.trim()} showPictures={false} /></div>}
            <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm">
              {count(follows?.length ?? null, 'following', follows?.length ? () => push({ view: 'follow-list', pubkeys: follows, title: 'Following' }) : null)}
              {count(total, 'followers', total || (followers.done && total === null) ? openFollowers : null, total === null && followers.done ? 'Your relays do not count them. Click to see some.' : 'As many as your relays know')}
              {known > 0 && (
                <span className="flex items-center gap-2 text-xs text-zinc-500">
                  <span className="flex">{faces.map(p => <SmallFace key={p} pubkey={p} />)}</span>
                  <button type="button" onClick={openKnown} className="hover:underline">
                    {known === 1 ? 'followed by 1 person you follow' : `followed by ${known.toLocaleString()} people you follow`}
                  </button>
                </span>
              )}
            </div>
            <div className="space-y-1">
              {website && (
                <a href={website} target="_blank" rel="noopener noreferrer" className="flex items-center gap-1.5 text-xs text-accent hover:underline"><IconWorld size={13} className="shrink-0" /> <span className="truncate">{website.replace(/^https?:\/\//, '').replace(/\/$/, '')}</span></a>
              )}
              {valid && <CopyLine icon={<IconAt size={13} />} text={npub} shown={`${npub.slice(0, 14)}...${npub.slice(-8)}`} title="Copy npub" onQr={() => setQr('nostr')} copied={copied === 'npub'} onCopy={() => copy('npub', npub)} />}
              {lightning && <CopyLine icon={<IconBolt size={13} className="text-zap" />} text={lightning} title="Copy the Lightning address" onQr={code ? () => setQr('lightning') : undefined} copied={copied === 'lightning'} onCopy={() => copy('lightning', lightning)} />}
              {sp && <CopyLine icon={<IconCurrencyBitcoin size={13} className="text-amber-500" />} text={sp} shown={`${sp.slice(0, 14)}...${sp.slice(-8)}`} title="Copy the Silent Payments address" onQr={() => setQr('sp')} copied={copied === 'sp'} onCopy={() => copy('sp', sp)} />}
              {others.slice(0, allWays ? undefined : WAYS).map(target => {
                const { type, address } = target;
                const id = idOf(target);
                const name = payName(type);
                return (
                  <CopyLine key={id} icon={<IconWallet size={13} />} text={address} shown={`${name}: ${shortOf(address)}`} title={`Copy, for ${name}`} copied={copied === id} onCopy={() => copy(id, address)} onQr={() => setQr(id)} />
                );
              })}
              {others.length > WAYS && !allWays && <button type="button" onClick={() => setAllWays(true)} className="text-xs text-accent hover:underline">{others.length - WAYS} more ways to pay</button>}
              {isSelf && <button type="button" onClick={() => push({ view: 'pay-targets' })} className="flex items-center gap-1.5 text-xs text-zinc-400 hover:text-accent hover:underline"><IconWallet size={13} /> Ways to pay you</button>}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
