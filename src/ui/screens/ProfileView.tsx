import { useEffect, useState, useCallback, useMemo } from 'react';
import {
  IconRosetteDiscountCheckFilled,
  IconPencil,
  IconCheck,
  IconX,
  IconMail,
  IconBolt,
  IconHeart,
  IconBan,
  IconEyeOff,
  IconPin,
  IconCurrencyBitcoin,
  IconCopy,
  IconQrcode,
} from '@tabler/icons-react';
import QRCode from 'qrcode';
import { isSpAddress } from '../../core/nsp';
import { fetchNip352Address } from '../../core/events/nip352';
import { zapInvoiceFromEvent, type NDKEvent } from '@nostr-dev-kit/ndk';
import { useNDK } from '../../core/ndk';
import { useProfile, useFollows, useFeed, useAllPosts, useNip05, useBlocks, useMutes } from '../feed/hooks';
import { EventCard } from '../feed/EventCard';
import { OlderPosts, useShown } from '../feed/OlderPosts';
import { addBlock, removeBlock } from '../../core/store/blocks';
import { addMute, removeMute } from '../../core/store/mutes';
import { publishMuteList, fetchNip51List, UncertainRelaysError } from '../../core/events/lists';
import { follow, unfollow } from '../../core/events/follows';
import { publishProfile } from '../../core/events/publish';
import { isMediaKind, linkedFiles } from '../../core/events/media';
import { answeredIds } from '../../core/events/tree';
import { NETWORK_KINDS } from '../../core/feed/wot';
import { fetchLatestEvent } from '../../core/events/fetch';
import { runListAction } from '../../core/events/listAction';
import { UncertainRelaysNotice } from '../components/ListNotFoundConfirm';
import { useListActionConfirm } from '../context/ListActionContext';
import { clearNoFollowsYet, hasNoFollowsYet } from '../../core/store/newAccount';
import { NoteCard } from '../components/NoteCard';
import { ZapModal } from '../components/ZapModal';
import { nip19 } from 'nostr-tools';
import { encodePubkey, truncateNpub } from '../../core/keys';
import { useAccount } from '../context/AccountContext';
import { useNav } from '../context/NavContext';
import { checkName, claimName, releaseName, PubkeyTakenError } from '../../core/names/nostruNet';

const FILE_RE = /https?:\/\/\S+\.(?:jpg|jpeg|png|gif|webp|avif|mp4|webm|mov|m4v)(?:[?#]\S*)?/i;

type ProfileTab = 'posts' | 'replies' | 'media' | 'likes' | 'zaps' | 'you';

const isReply = (ev: NDKEvent) => ev.kind === 1 && answeredIds(ev).length > 0;
const isRepost = (ev: NDKEvent) => ev.kind === 6 || ev.kind === 16;

function Spinner() {
  return (
    <div className="flex justify-center py-8">
      <div className="w-5 h-5 rounded-full border-2 border-accent border-t-transparent animate-spin" />
    </div>
  );
}

function ProfileAvatar({ pubkey, name, picture }: { pubkey: string; name?: string; picture?: string }) {
  const [imgFailed, setImgFailed] = useState(false);
  const initials = (name ?? pubkey).slice(0, 2).toUpperCase();
  const hue = parseInt(pubkey.slice(0, 4), 16) % 360;

  if (picture && !imgFailed) {
    return (
      <div className="w-16 h-16 rounded-full overflow-hidden shrink-0 border-2 border-white dark:border-zinc-900">
        <img
          src={picture}
          alt=""
          className="w-full h-full object-cover"
          onError={() => setImgFailed(true)}
          loading="lazy"
        />
      </div>
    );
  }

  return (
    <div
      className="w-16 h-16 rounded-full flex items-center justify-center text-lg font-medium text-white shrink-0 border-2 border-white dark:border-zinc-900"
      style={{ backgroundColor: `hsl(${hue} 60% 45%)` }}
    >
      {initials}
    </div>
  );
}

function LikeCard({ event }: { event: NDKEvent }) {
  const ts = event.created_at ?? 0;
  const reaction = event.content || '+';
  const eTag = event.tags.find(t => t[0] === 'e')?.[1];
  const label = eTag ? `${eTag.slice(0, 8)}...` : 'a note';

  return (
    <article className="px-4 py-3 border-b border-zinc-100 dark:border-zinc-800 flex items-start gap-3">
      <span className="text-lg mt-0.5">{reaction === '+' ? '❤' : reaction}</span>
      <div className="flex-1 min-w-0">
        <p className="text-sm text-zinc-600 dark:text-zinc-400">
          Liked <span className="font-mono text-xs">{label}</span>
        </p>
        <p className="text-xs text-zinc-400 mt-0.5">
          {new Date(ts * 1000).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}
        </p>
      </div>
      <IconHeart size={14} className="text-red-400 shrink-0 mt-1" />
    </article>
  );
}

function ZapSenderName({ pubkey }: { pubkey: string }) {
  const profile = useProfile(pubkey);
  const fallback = pubkey.length === 64 ? truncateNpub(encodePubkey(pubkey)) : pubkey.slice(0, 12);
  return <>{profile?.displayName ?? profile?.name ?? fallback}</>;
}

function ZapCard({ event }: { event: NDKEvent }) {
  const invoice = zapInvoiceFromEvent(event);
  const ts = event.created_at ?? 0;
  const sats = invoice ? Math.round(invoice.amount / 1000) : null;
  const sender = invoice?.zappee ?? null;

  return (
    <article className="px-4 py-3 border-b border-zinc-100 dark:border-zinc-800 flex items-start gap-3">
      <IconBolt size={16} className="text-zap shrink-0 mt-0.5" />
      <div className="flex-1 min-w-0">
        <p className="text-sm text-zinc-700 dark:text-zinc-300">
          {sender ? <ZapSenderName pubkey={sender} /> : 'Someone'}
          {sats !== null && <span className="font-semibold text-zap"> zapped {sats.toLocaleString()} sats</span>}
          {invoice?.comment && <span className="text-zinc-500"> &middot; {invoice.comment}</span>}
        </p>
        <p className="text-xs text-zinc-400 mt-0.5">
          {new Date(ts * 1000).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}
        </p>
      </div>
    </article>
  );
}

function QrModal({ value, onClose }: { value: string; onClose: () => void }) {
  const [dataUrl, setDataUrl] = useState<string | null>(null);

  useEffect(() => {
    QRCode.toDataURL(value, { width: 256, margin: 2, color: { dark: '#18181b', light: '#ffffff' } })
      .then(setDataUrl)
      .catch(() => {});
  }, [value]);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60"
      onClick={onClose}
    >
      <div
        className="bg-white dark:bg-zinc-900 rounded-xl p-5 flex flex-col items-center gap-3 shadow-xl w-64"
        onClick={e => e.stopPropagation()}
      >
        {dataUrl
          ? <img src={dataUrl} alt="QR code" className="w-48 h-48 rounded" />
          : <div className="w-48 h-48 flex items-center justify-center">
              <div className="w-6 h-6 rounded-full border-2 border-accent border-t-transparent animate-spin" />
            </div>
        }
        <p className="text-[10px] text-zinc-400 font-mono break-all text-center leading-relaxed">
          {value.slice(0, 20)}...{value.slice(-8)}
        </p>
        <button
          onClick={onClose}
          className="text-xs text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-300 transition-colors"
        >
          Close
        </button>
      </div>
    </div>
  );
}

// Only an address that the profile's owner published. One worked out from the npub may never be looked at.
function SpAddressRow({ address }: { address: string | null }) {
  const [copied, setCopied] = useState(false);
  const [qrOpen, setQrOpen] = useState(false);
  if (!address || !isSpAddress(address)) return null;

  const handleCopy = () => {
    navigator.clipboard.writeText(address).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    });
  };

  return (
    <>
      <div className="flex items-center gap-1.5 mt-2">
        <IconCurrencyBitcoin size={13} className="text-amber-500 shrink-0" />
        <span className="text-xs font-mono text-zinc-400 truncate flex-1" title={address}>
          {address.slice(0, 24)}...
        </span>
        <button
          onClick={() => setQrOpen(true)}
          title="Show QR code"
          className="text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-300 transition-colors shrink-0"
        >
          <IconQrcode size={12} />
        </button>
        <button
          onClick={handleCopy}
          title="Copy Silent Payment address"
          className="text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-300 transition-colors shrink-0"
        >
          {copied ? <IconCheck size={12} className="text-green-500" /> : <IconCopy size={12} />}
        </button>
      </div>
      {qrOpen && <QrModal value={address} onClose={() => setQrOpen(false)} />}
    </>
  );
}

function CopyNpubRow({ pubkey }: { pubkey: string }) {
  const [copied, setCopied] = useState<'npub' | 'nprofile' | null>(null);

  if (!pubkey || pubkey.length !== 64) return null;

  let fullNpub: string;
  try { fullNpub = encodePubkey(pubkey); } catch { return null; }

  const copy = (type: 'npub' | 'nprofile') => {
    let text: string;
    try {
      text = type === 'npub'
        ? fullNpub
        : nip19.nprofileEncode({ pubkey, relays: ['wss://relay.damus.io', 'wss://nos.lol'] });
    } catch { return; }
    navigator.clipboard.writeText(text).then(() => {
      setCopied(type);
      setTimeout(() => setCopied(null), 1500);
    }).catch(() => {});
  };

  return (
    <div className="flex items-center gap-1.5 mt-0.5">
      <p className="text-xs text-zinc-400 font-mono">{truncateNpub(fullNpub)}</p>
      <button onClick={() => copy('npub')} title="Copy npub" className="text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-300 transition-colors shrink-0">
        {copied === 'npub' ? <IconCheck size={11} className="text-green-500" /> : <IconCopy size={11} />}
      </button>
      <button onClick={() => copy('nprofile')} title="Copy as nprofile" className="text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-300 transition-colors shrink-0 text-[10px] font-mono leading-none">
        {copied === 'nprofile' ? <IconCheck size={11} className="text-green-500" /> : 'nprofile'}
      </button>
    </div>
  );
}

interface EditState {
  name: string;
  displayName: string;
  about: string;
  website: string;
  lud16: string;
  picture: string;
  banner: string;
  nip05: string;
}

const NOSTRU_NAME_RE = /^[a-z0-9][a-z0-9_-]{0,28}[a-z0-9]$|^[a-z0-9]$/;

function Nip05ClaimWidget({ pubkey, onClaim }: { pubkey: string; onClaim: (identifier: string) => void }) {
  const { ndk } = useNDK();
  const { session } = useAccount();
  const remote = session.status === 'unlocked' ? session.account.remote : undefined;
  const [name, setName] = useState('');
  const [avail, setAvail] = useState<'idle' | 'checking' | 'available' | 'taken' | 'invalid'>('idle');
  const [claiming, setClaiming] = useState(false);
  const [claimErr, setClaimErr] = useState('');
  const [claimed, setClaimed] = useState(false);
  const [pubkeyTaken, setPubkeyTaken] = useState<string | null>(null);
  const [releaseConfirm, setReleaseConfirm] = useState(false);
  const [releasing, setReleasing] = useState(false);
  const [releaseErr, setReleaseErr] = useState('');

  useEffect(() => {
    if (!name) { setAvail('idle'); return; }
    if (!NOSTRU_NAME_RE.test(name)) { setAvail('invalid'); return; }
    setAvail('checking');
    const t = setTimeout(() => {
      checkName(name)
        .then(d => setAvail(d.available ? 'available' : 'taken'))
        .catch(() => setAvail('idle'));
    }, 400);
    return () => clearTimeout(t);
  }, [name]);

  const handleClaim = async () => {
    if (claiming || avail !== 'available' || !ndk) return;
    setClaiming(true);
    setClaimErr('');
    setPubkeyTaken(null);
    try {
      await claimName(ndk, name, pubkey);
      setClaimed(true);
      onClaim(`${name}@nostru.net`);
    } catch (err) {
      if (err instanceof PubkeyTakenError) {
        setPubkeyTaken(err.owned);
      } else {
        setClaimErr(err instanceof Error ? err.message : 'Claim failed');
      }
    } finally { setClaiming(false); }
  };

  const handleRelease = async () => {
    if (!pubkeyTaken || releasing || !ndk) return;
    setReleasing(true);
    setReleaseErr('');
    try {
      await releaseName(ndk, pubkeyTaken, pubkey);
      setReleaseConfirm(false);
      setPubkeyTaken(null);
      if (name && NOSTRU_NAME_RE.test(name)) {
        setAvail('checking');
        checkName(name)
          .then(d => setAvail(d.available ? 'available' : 'taken'))
          .catch(() => setAvail('idle'));
      }
    } catch (err) {
      setReleaseErr(err instanceof Error ? err.message : 'Release failed');
    } finally { setReleasing(false); }
  };

  if (claimed) return (
    <p className="text-xs text-green-500 mt-1.5 flex items-center gap-1">
      <IconCheck size={11} /> {name}@nostru.net claimed - save profile to publish
    </p>
  );

  if (pubkeyTaken !== null) {
    if (releaseConfirm) return (
      <div className="mt-2 pt-2 border-t border-zinc-100 dark:border-zinc-800">
        <p className="text-xs text-zinc-500 mb-2">Release {pubkeyTaken}@nostru.net? Anyone will be able to claim it.</p>
        <div className="flex gap-2">
          <button
            onClick={() => void handleRelease()}
            disabled={releasing}
            className="px-3 py-1.5 text-xs font-medium rounded bg-red-500 text-white disabled:opacity-40 transition-colors"
          >
            {releasing ? <span className="w-3 h-3 border-2 border-white/30 border-t-white rounded-full animate-spin inline-block" /> : 'Release'}
          </button>
          <button
            onClick={() => setReleaseConfirm(false)}
            disabled={releasing}
            className="px-3 py-1.5 text-xs font-medium rounded bg-zinc-200 dark:bg-zinc-700 text-zinc-700 dark:text-zinc-200 disabled:opacity-40 transition-colors"
          >
            Cancel
          </button>
        </div>
        {releasing && remote && <p className="text-xs text-zinc-400 mt-1">Approve it on your phone.</p>}
        {releaseErr && <p className="text-xs text-red-400 mt-1">{releaseErr}</p>}
      </div>
    );
    return (
      <div className="mt-2 pt-2 border-t border-zinc-100 dark:border-zinc-800">
        <p className="text-xs text-zinc-500 mb-2">This account already has {pubkeyTaken}@nostru.net.</p>
        <div className="flex gap-2">
          <button
            onClick={() => onClaim(`${pubkeyTaken}@nostru.net`)}
            className="px-3 py-1.5 text-xs font-medium rounded bg-accent text-white transition-colors"
          >
            Use it
          </button>
          <button
            onClick={() => setReleaseConfirm(true)}
            className="px-3 py-1.5 text-xs font-medium rounded bg-zinc-200 dark:bg-zinc-700 text-zinc-700 dark:text-zinc-200 transition-colors"
          >
            Release it
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="mt-2 pt-2 border-t border-zinc-100 dark:border-zinc-800">
      <p className="text-xs text-zinc-400 mb-1.5">Claim a free name@nostru.net</p>
      <div className="flex gap-1.5 items-center">
        <input
          value={name}
          onChange={e => setName(e.target.value.toLowerCase())}
          placeholder="yourname"
          maxLength={30}
          className="flex-1 min-w-0 px-2 py-1.5 text-sm rounded border border-zinc-200 dark:border-zinc-700 bg-transparent focus:outline-none focus:ring-1 focus:ring-accent font-mono"
        />
        <span className="text-xs text-zinc-400 shrink-0">@nostru.net</span>
        <button
          onClick={() => void handleClaim()}
          disabled={avail !== 'available' || claiming}
          className="px-3 py-1.5 text-xs font-medium rounded bg-accent text-white disabled:opacity-40 transition-colors shrink-0"
        >
          {claiming ? <span className="w-3 h-3 border-2 border-white/30 border-t-white rounded-full animate-spin inline-block" /> : 'Claim'}
        </button>
      </div>
      {claiming && remote      && <p className="text-xs text-zinc-400 mt-1">Approve it on your phone.</p>}
      {avail === 'available' && !claiming && <p className="text-xs text-green-500 mt-1">{name}@nostru.net is available</p>}
      {avail === 'taken'     && <p className="text-xs text-red-400 mt-1">{name}@nostru.net is taken or reserved</p>}
      {avail === 'invalid'   && <p className="text-xs text-zinc-400 mt-1">Only a-z, 0-9, hyphens, underscores</p>}
      {claimErr              && <p className="text-xs text-red-400 mt-1">{claimErr}</p>}
    </div>
  );
}

const EDIT_FIELDS = [
  { key: 'displayName', label: 'Display name', placeholder: 'Your display name' },
  { key: 'name', label: 'Username', placeholder: 'username' },
  { key: 'about', label: 'About', placeholder: 'Short bio' },
  { key: 'website', label: 'Website', placeholder: 'https://...' },
  { key: 'lud16', label: 'Lightning address', placeholder: 'you@wallet.com' },
  { key: 'picture', label: 'Avatar URL', placeholder: 'https://...' },
  { key: 'banner', label: 'Banner URL', placeholder: 'https://...' },
] as const;

export function ProfileView({ pubkey }: { pubkey: string }) {
  const { session } = useAccount();
  const selfPubkey = session.status === 'unlocked' ? session.account.pubkey : '';
  const isSelf = selfPubkey === pubkey;

  const { ndk } = useNDK();
  const { push } = useNav();
  const profile = useProfile(pubkey);
  const verified = useNip05(profile?.nip05 ?? undefined, pubkey);
  const followList = useFollows(selfPubkey);
  const blocks = useBlocks();
  const mutes = useMutes();
  const isBlocked = blocks.has(pubkey);
  const isMuted = mutes.has(pubkey);
  const [isFollowing, setIsFollowing] = useState<boolean | null>(null);
  const [followBusy, setFollowBusy] = useState(false);
  const [blockBusy, setBlockBusy] = useState(false);
  const [muteBusy, setMuteBusy] = useState(false);
  const [pinnedEvents, setPinnedEvents] = useState<NDKEvent[]>([]);
  const [editing, setEditing] = useState(false);
  const [editLoading, setEditLoading] = useState(false);
  const [editUncertain, setEditUncertain] = useState<{ responded: number; total: number } | null>(null);
  const [profileIsNew, setProfileIsNew] = useState(false);
  const [baseEditState, setBaseEditState] = useState<EditState | null>(null);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState('');
  const [profileError, setProfileError] = useState('');
  const [zapOpen, setZapOpen] = useState(false);
  const [nip352Address, setNip352Address] = useState<string | null>(null);

  useEffect(() => {
    setNip352Address(null);
    if (!ndk) return;
    let active = true;
    fetchNip352Address(ndk, pubkey).then(a => { if (active) setNip352Address(a); }).catch(() => { /* silent */ });
    return () => { active = false; };
  }, [ndk, pubkey]);
  const [activeTab, setActiveTab] = useState<ProfileTab>('posts');
  const [editState, setEditState] = useState<EditState>({
    name: '', displayName: '', about: '', website: '', lud16: '', picture: '', banner: '', nip05: '',
  });

  const TABS: { id: ProfileTab; label: string }[] = [
    { id: 'posts', label: 'Posts' },
    { id: 'replies', label: 'Replies' },
    { id: 'media', label: 'Media' },
    { id: 'likes', label: 'Likes' },
    { id: 'zaps', label: 'Zaps' },
    ...(!isSelf && selfPubkey ? [{ id: 'you' as ProfileTab, label: 'You' }] : []),
  ];

  useEffect(() => {
    if (followList.list !== null) setIsFollowing(followList.list.includes(pubkey));
  }, [followList.list, pubkey]);

  const confirm = useListActionConfirm();

  const startEdit = useCallback(async () => {
    if (!ndk) return;
    setEditLoading(true);
    setEditUncertain(null);
    setSaveError('');
    setProfileError('');
    try {
      const result = await fetchLatestEvent(ndk, { kinds: [0], authors: [pubkey] });
      if (result.status === 'uncertain') {
        setEditUncertain({ responded: result.responded, total: result.total });
        return;
      }
      if (result.status === 'not_found') {
        const { ListNotFoundError } = await import('../../core/events/lists');
        const confirmed = await confirm(new ListNotFoundError(0, result.responded, result.total));
        if (!confirmed) return;
        const empty: EditState = { name: '', displayName: '', about: '', website: '', lud16: '', picture: '', banner: '', nip05: '' };
        setBaseEditState(empty);
        setEditState(empty);
        setProfileIsNew(true);
        setEditing(true);
        return;
      }
      let parsed: Record<string, unknown> | null = null;
      try { parsed = JSON.parse(result.event.content) as Record<string, unknown>; } catch { /* fall through */ }
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
        setProfileError('Profile data is corrupted. Cannot edit.');
        return;
      }
      const str = (k: string) => typeof parsed![k] === 'string' ? (parsed![k] as string) : '';
      const initial: EditState = {
        name: str('name'),
        displayName: str('display_name'),
        about: str('about'),
        website: str('website'),
        lud16: str('lud16'),
        picture: str('picture'),
        banner: str('banner'),
        nip05: str('nip05'),
      };
      setBaseEditState(initial);
      setEditState(initial);
      setProfileIsNew(false);
      setEditing(true);
    } finally {
      setEditLoading(false);
    }
  }, [ndk, pubkey, confirm]);

  const handleSave = useCallback(async () => {
    if (!ndk || saving) return;
    setSaving(true);
    setSaveError('');
    try {
      // Only send fields that changed; '' only for fields that had a value and were cleared
      const meta: Record<string, string> = {};
      const FIELD_MAP: [keyof EditState, string][] = [
        ['name', 'name'], ['displayName', 'display_name'], ['about', 'about'],
        ['website', 'website'], ['lud16', 'lud16'], ['picture', 'picture'],
        ['banner', 'banner'], ['nip05', 'nip05'],
      ];
      for (const [stateKey, nostrKey] of FIELD_MAP) {
        const cur = editState[stateKey];
        const base = baseEditState?.[stateKey] ?? '';
        if (cur !== base) meta[nostrKey] = cur;
      }
      if (Object.keys(meta).length > 0) await publishProfile(ndk, meta, { force: profileIsNew });
      setProfileIsNew(false);
      setEditing(false);
    } catch (err) {
      if (err instanceof UncertainRelaysError) {
        setSaveError(`Not enough relays answered (${err.responded}/${err.total}). Nothing was published. Settings, Relays shows which ones are not connected.`);
      } else {
        setSaveError('Could not save profile');
      }
    } finally {
      setSaving(false);
    }
  }, [ndk, saving, editState, baseEditState, profileIsNew]);

  useEffect(() => {
    if (!ndk) return;
    let cancelled = false;
    fetchNip51List(ndk, pubkey, 10001).then(async ids => {
      if (cancelled || ids.length === 0) return;
      const evSet = await ndk.fetchEvents({ ids });
      if (!cancelled) setPinnedEvents(Array.from(evSet));
    }).catch(() => {});
    return () => { cancelled = true; };
  }, [ndk, pubkey]);

  const handleMuteToggle = async () => {
    if (muteBusy || !selfPubkey) return;
    setMuteBusy(true);
    setProfileError('');
    try {
      if (isMuted) {
        await removeMute(selfPubkey, pubkey);
        if (ndk) await runListAction({
          publish: (force) => publishMuteList(ndk, 'remove', pubkey, force ? { force } : undefined),
          confirm,
          revert: () => { void addMute(selfPubkey, pubkey); },
          onError: setProfileError,
        });
      } else {
        await addMute(selfPubkey, pubkey);
        if (ndk) await runListAction({
          publish: (force) => publishMuteList(ndk, 'add', pubkey, force ? { force } : undefined),
          confirm,
          revert: () => { void removeMute(selfPubkey, pubkey); },
          onError: setProfileError,
        });
      }
    } finally {
      setMuteBusy(false);
    }
  };

  const handleBlockToggle = async () => {
    if (blockBusy || !selfPubkey) return;
    setBlockBusy(true);
    try {
      if (isBlocked) await removeBlock(selfPubkey, pubkey);
      else await addBlock(selfPubkey, pubkey);
    } finally {
      setBlockBusy(false);
    }
  };

  const handleFollowToggle = async () => {
    if (!ndk || isFollowing === null || followBusy) return;
    const optimistic = !isFollowing;
    setIsFollowing(optimistic);
    setFollowBusy(true);
    try {
      if (optimistic) {
        await runListAction({
          publish: async (force) => {
            const fresh = !!selfPubkey && await hasNoFollowsYet(selfPubkey);
            await follow(ndk, pubkey, { force: force || fresh, isNew: fresh });
            if (fresh) await clearNoFollowsYet(selfPubkey);
          },
          confirm,
          revert: () => setIsFollowing(false),
          onError: (msg) => { setIsFollowing(false); setProfileError(msg); },
        });
      } else {
        try {
          await unfollow(ndk, pubkey);
        } catch {
          setIsFollowing(true);
          setProfileError('Could not update follow list');
        }
      }
    } finally {
      setFollowBusy(false);
    }
  };

  const { list: profileFollows } = useFollows(pubkey);
  const followerFeed = useFeed({ kinds: [3], '#p': [pubkey], limit: 1000 }, !!ndk);
  const followerCount = useMemo(
    () => new Set(followerFeed.events.map(e => e.pubkey)).size,
    [followerFeed.events],
  );

  const author = useMemo(() => [pubkey], [pubkey]);
  const all = useAllPosts(author, NETWORK_KINDS);
  const own = all.events;
  const [shown, showMore, showFirst] = useShown();
  const likeFeed = useFeed(
    { kinds: [7], authors: [pubkey], limit: 50 },
    !!ndk && activeTab === 'likes',
  );
  const zapFeed = useFeed(
    { kinds: [9735], '#p': [pubkey], limit: 50 },
    !!ndk && activeTab === 'zaps',
  );
  const youFeed = useFeed(
    { kinds: [1, 6, 7, 9735] as number[], authors: [pubkey], '#p': [selfPubkey], limit: 100 },
    !!ndk && activeTab === 'you' && !isSelf && !!selfPubkey,
  );

  const mine = useMemo(() => {
    if (activeTab === 'posts') return own.filter(ev => !isReply(ev));
    if (activeTab === 'replies') return own.filter(isReply);
    if (activeTab !== 'media') return null;
    return own.filter(ev => isMediaKind(ev.kind) || (!isRepost(ev) && ev.kind !== 30023 && (FILE_RE.test(ev.content) || linkedFiles(ev.tags).size > 0)));
  }, [own, activeTab]);

  const tabContent: () => { events: NDKEvent[] | null; eose: boolean; component?: 'like' | 'zap' } = () => {
    switch (activeTab) {
      case 'likes': return { events: likeFeed.events, eose: likeFeed.eose, component: 'like' };
      case 'zaps': return { events: zapFeed.events, eose: zapFeed.eose, component: 'zap' };
      case 'you': return { events: youFeed.events, eose: youFeed.eose };
      default: return { events: [], eose: true };
    }
  };

  const { events, eose, component } = tabContent();

  const npub = pubkey.length === 64 ? truncateNpub(encodePubkey(pubkey)) : pubkey.slice(0, 12);
  const displayName = profile?.displayName ?? profile?.name ?? npub;

  return (
    <div className="flex flex-col h-full overflow-hidden">
      <div className="overflow-y-auto flex-1">
        {profile?.banner && (
          <div className="h-24 w-full overflow-hidden bg-zinc-200 dark:bg-zinc-800">
            <img src={profile.banner} alt="" className="w-full h-full object-cover" loading="lazy"
              onError={e => { (e.currentTarget as HTMLImageElement).style.display = 'none'; }} />
          </div>
        )}

        <div className="px-4 pt-3 pb-4 border-b border-zinc-100 dark:border-zinc-800 space-y-3">
          <div className="flex items-end justify-between gap-3">
            <ProfileAvatar
              pubkey={pubkey}
              name={profile?.displayName ?? profile?.name}
              picture={profile?.picture ?? undefined}
            />
            <div className="flex items-center gap-2 pb-1">
              {!isSelf && (
                <>
                  <button
                    onClick={() => push({ view: 'conversation', peerPubkey: pubkey })}
                    title="Direct message"
                    className="flex items-center gap-1 px-3 py-1.5 text-xs font-medium rounded-full border border-zinc-300 dark:border-zinc-600 text-zinc-600 dark:text-zinc-400 hover:border-accent hover:text-accent transition-colors"
                  >
                    <IconMail size={12} /> DM
                  </button>
                  {profile?.lud16 && (
                    <button
                      onClick={() => setZapOpen(true)}
                      title="Zap"
                      className="flex items-center gap-1 px-3 py-1.5 text-xs font-medium rounded-full border border-zinc-300 dark:border-zinc-600 text-zinc-600 dark:text-zinc-400 hover:border-zap hover:text-zap transition-colors"
                    >
                      <IconBolt size={12} /> Zap
                    </button>
                  )}
                  <button
                    onClick={handleFollowToggle}
                    disabled={followBusy || isFollowing === null}
                    className={`px-4 py-1.5 text-xs font-medium rounded-full border transition-colors disabled:opacity-50 ${
                      isFollowing
                        ? 'border-zinc-300 dark:border-zinc-600 text-zinc-600 dark:text-zinc-400 hover:border-red-400 hover:text-red-500'
                        : 'bg-accent border-accent text-white hover:bg-accent/90'
                    }`}
                  >
                    {isFollowing ? 'Following' : 'Follow'}
                  </button>
                  {followList.uncertain && (
                    <button
                      onClick={followList.retry}
                      title="Retry loading follow list"
                      className="px-3 py-1.5 text-xs font-medium rounded-full border border-zinc-300 dark:border-zinc-600 text-zinc-500 hover:text-accent hover:border-accent transition-colors"
                    >
                      Retry
                    </button>
                  )}
                  <button
                    onClick={() => void handleMuteToggle()}
                    disabled={muteBusy}
                    title={isMuted ? 'Unmute' : 'Mute'}
                    className={`flex items-center gap-1 px-3 py-1.5 text-xs font-medium rounded-full border transition-colors disabled:opacity-50 ${
                      isMuted
                        ? 'border-amber-400 text-amber-500 hover:border-zinc-300 hover:text-zinc-500'
                        : 'border-zinc-300 dark:border-zinc-600 text-zinc-400 hover:border-amber-400 hover:text-amber-500'
                    }`}
                  >
                    <IconEyeOff size={12} />
                    {isMuted ? 'Muted' : 'Mute'}
                  </button>
                  <button
                    onClick={() => void handleBlockToggle()}
                    disabled={blockBusy}
                    title={isBlocked ? 'Unblock' : 'Block'}
                    className={`flex items-center gap-1 px-3 py-1.5 text-xs font-medium rounded-full border transition-colors disabled:opacity-50 ${
                      isBlocked
                        ? 'border-red-400 text-red-500 hover:border-zinc-300 hover:text-zinc-500'
                        : 'border-zinc-300 dark:border-zinc-600 text-zinc-400 hover:border-red-400 hover:text-red-500'
                    }`}
                  >
                    <IconBan size={12} />
                    {isBlocked ? 'Blocked' : 'Block'}
                  </button>
                </>
              )}
              {isSelf && !editing && (
                <button
                  onClick={() => void startEdit()}
                  disabled={editLoading}
                  className="flex items-center gap-1 px-3 py-1.5 text-xs font-medium rounded-full border border-zinc-300 dark:border-zinc-600 text-zinc-600 dark:text-zinc-400 hover:border-accent hover:text-accent transition-colors disabled:opacity-50"
                >
                  {editLoading
                    ? <span className="w-3 h-3 border-2 border-zinc-400/30 border-t-zinc-400 rounded-full animate-spin" />
                    : <IconPencil size={12} />
                  }
                  Edit
                </button>
              )}
            </div>
            {editUncertain && !editing && (
              <div className="mt-2 flex items-center gap-2">
                <UncertainRelaysNotice responded={editUncertain.responded} total={editUncertain.total} />
                <button type="button" onClick={() => void startEdit()} className="text-xs text-purple-600 underline dark:text-purple-400">Retry</button>
              </div>
            )}
            {profileError && <p className="text-xs text-red-500 mt-1">{profileError}</p>}
          </div>

          {editing ? (
            <div className="space-y-2">
              {EDIT_FIELDS.map(({ key, label, placeholder }) => (
                <div key={key}>
                  <label className="text-xs text-zinc-400 block mb-0.5">{label}</label>
                  <input
                    value={editState[key]}
                    onChange={e => setEditState(prev => ({ ...prev, [key]: e.target.value }))}
                    placeholder={placeholder}
                    className="w-full px-2 py-1.5 text-sm rounded border border-zinc-200 dark:border-zinc-700 bg-transparent focus:outline-none focus:ring-1 focus:ring-accent"
                  />
                </div>
              ))}
              <div>
                <label className="text-xs text-zinc-400 block mb-0.5">NIP-05 identifier</label>
                <input
                  value={editState.nip05}
                  onChange={e => setEditState(prev => ({ ...prev, nip05: e.target.value }))}
                  placeholder="you@nostru.net"
                  className="w-full px-2 py-1.5 text-sm rounded border border-zinc-200 dark:border-zinc-700 bg-transparent focus:outline-none focus:ring-1 focus:ring-accent"
                />
                <Nip05ClaimWidget
                  pubkey={pubkey}
                  onClaim={identifier => setEditState(prev => ({ ...prev, nip05: identifier }))}
                />
              </div>
              <div className="flex gap-2 pt-1">
                <button
                  onClick={() => void handleSave()}
                  disabled={saving}
                  className="flex items-center gap-1 px-3 py-1.5 text-xs font-medium rounded-full bg-accent text-white hover:bg-accent/90 disabled:opacity-50 transition-colors"
                >
                  {saving
                    ? <span className="w-3 h-3 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                    : <IconCheck size={12} />
                  }
                  Save
                </button>
                <button
                  onClick={() => setEditing(false)}
                  className="flex items-center gap-1 px-3 py-1.5 text-xs font-medium rounded-full border border-zinc-300 dark:border-zinc-600 text-zinc-500 hover:text-zinc-700 dark:hover:text-zinc-300 transition-colors"
                >
                  <IconX size={12} /> Cancel
                </button>
              </div>
              {saveError && <p className="text-xs text-red-500 mt-1">{saveError}</p>}
            </div>
          ) : (
            <div>
              <div className="flex items-center gap-1.5">
                <p className="font-semibold text-sm">{displayName}</p>
                {verified && (
                  <IconRosetteDiscountCheckFilled size={14} className="text-accent shrink-0" aria-label="NIP-05 verified" />
                )}
              </div>
              <CopyNpubRow pubkey={pubkey} />
              {profile?.nip05 && (
                <p className="text-xs text-zinc-400 mt-0.5">{profile.nip05}</p>
              )}
              {profile?.about && (
                <p className="text-sm text-zinc-600 dark:text-zinc-400 mt-2 leading-relaxed">{profile.about}</p>
              )}
              {profile?.website && (
                <a
                  href={profile.website}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-xs text-accent mt-1 truncate block hover:underline"
                >
                  {profile.website}
                </a>
              )}
              <div className="flex gap-4 mt-2 text-sm">
                <button
                  onClick={() => profileFollows?.length && push({ view: 'follow-list', pubkeys: profileFollows, title: 'Following' })}
                  className="hover:underline text-left disabled:cursor-default"
                  disabled={!profileFollows?.length}
                >
                  <span className="font-semibold">{profileFollows !== null ? profileFollows.length : '-'}</span>
                  <span className="text-zinc-400 ml-1">following</span>
                </button>
                <button
                  onClick={() => followerCount > 0 && push({ view: 'follow-list', pubkeys: [...new Set(followerFeed.events.map(e => e.pubkey))], title: 'Followers' })}
                  className="hover:underline text-left disabled:cursor-default"
                  disabled={followerCount === 0}
                >
                  <span className="font-semibold">{followerCount > 0 ? followerCount : '-'}</span>
                  <span className="text-zinc-400 ml-1">followers</span>
                </button>
              </div>
              <SpAddressRow address={nip352Address} />
            </div>
          )}
        </div>

        <nav className="flex border-b border-zinc-100 dark:border-zinc-800 overflow-x-auto shrink-0">
          {TABS.map(({ id, label }) => (
            <button
              key={id}
              onClick={() => { setActiveTab(id); showFirst(); }}
              className={`px-4 py-2.5 text-xs font-medium whitespace-nowrap border-b-2 transition-colors ${
                activeTab === id
                  ? 'border-accent text-accent'
                  : 'border-transparent text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-300'
              }`}
            >
              {label}
            </button>
          ))}
        </nav>

        <div>
          {activeTab === 'posts' && pinnedEvents.length > 0 && (
            <div className="border-b border-zinc-100 dark:border-zinc-800">
              {pinnedEvents.map(ev => (
                <div key={`pin-${ev.id}`} className="relative">
                  <div className="flex items-center gap-1 px-4 pt-2 text-xs text-zinc-400">
                    <IconPin size={11} /> Pinned
                  </div>
                  <NoteCard event={ev} pinned />
                </div>
              ))}
            </div>
          )}
          {mine && (
            <>
              {mine.slice(0, shown).map(ev => <EventCard key={ev.id} event={ev} />)}
              <OlderPosts key={activeTab} have={mine.length} shown={shown} busy={all.busy} over={all.over} empty="Nothing here yet." onShow={showMore} onLoad={all.older} />
            </>
          )}
          {!mine && !eose && (events === null || events.length === 0) && <Spinner />}
          {!mine && eose && events !== null && events.length === 0 && (
            <p className="text-center text-zinc-400 text-sm py-8">Nothing here yet.</p>
          )}
          {!mine && events !== null && events.map(ev => {
            if (component === 'like') return <LikeCard key={ev.id} event={ev} />;
            if (component === 'zap') return <ZapCard key={ev.id} event={ev} />;
            if (ev.kind === 7) return <LikeCard key={ev.id} event={ev} />;
            if (ev.kind === 9735) return <ZapCard key={ev.id} event={ev} />;
            return <NoteCard key={ev.id} event={ev} />;
          })}
        </div>
      </div>

      {zapOpen && profile && (
        <ZapModal
          event={{ pubkey, id: '', content: '' } as unknown as NDKEvent}
          onClose={() => setZapOpen(false)}
        />
      )}
    </div>
  );
}

function FollowListRow({ pubkey }: { pubkey: string }) {
  const profile = useProfile(pubkey);
  const { push } = useNav();
  const npubShort = pubkey.length === 64 ? truncateNpub(encodePubkey(pubkey)) : pubkey.slice(0, 12);
  const name = profile?.displayName ?? profile?.name ?? npubShort;
  const hue = parseInt(pubkey.slice(0, 4), 16) % 360;

  return (
    <button
      onClick={() => push({ view: 'profile', pubkey })}
      className="flex items-center gap-3 px-4 py-3 hover:bg-zinc-50 dark:hover:bg-zinc-900 transition-colors w-full text-left border-b border-zinc-100 dark:border-zinc-800"
    >
      {profile?.picture
        ? <img src={profile.picture} alt="" className="w-8 h-8 rounded-full object-cover shrink-0" onError={e => { (e.currentTarget as HTMLImageElement).style.display = 'none'; }} />
        : <div className="w-8 h-8 rounded-full shrink-0 flex items-center justify-center text-xs font-medium text-white" style={{ backgroundColor: `hsl(${hue} 60% 45%)` }}>{name.slice(0, 2).toUpperCase()}</div>
      }
      <div className="min-w-0">
        <p className="text-sm font-medium truncate">{name}</p>
        <p className="text-xs text-zinc-400 font-mono truncate">{npubShort}</p>
      </div>
    </button>
  );
}

export function FollowListView({ pubkeys, title }: { pubkeys: string[]; title: string }) {
  return (
    <div className="flex flex-col h-full overflow-y-auto">
      <p className="text-xs text-zinc-400 px-4 py-2 border-b border-zinc-100 dark:border-zinc-800">
        {pubkeys.length} {title.toLowerCase()}
      </p>
      {pubkeys.map(pk => <FollowListRow key={pk} pubkey={pk} />)}
    </div>
  );
}
