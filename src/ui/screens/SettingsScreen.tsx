import { useEffect, useState, useCallback } from 'react';
import { IconPlus, IconTrash, IconRefresh, IconSun, IconMoon, IconEyeOff, IconShieldOff, IconShieldCheck, IconLock, IconDeviceMobile } from '@tabler/icons-react';
import { NDKRelayStatus } from '@nostr-dev-kit/ndk';
import { PasswordInput } from '../components/PasswordInput';
import { SettingsTransfer } from '../components/SettingsTransfer';
import { MoveToPhone } from '../components/account-flows/MoveToPhone';
import { useAccount } from '../context/AccountContext';
import { useNDK } from '../../core/ndk';
import { DEFAULT_RELAYS } from '../../core/ndk/config';
import { getSavedRelays, saveRelays, type RelayConfig } from '../../core/store/relays';
import { switchRelays } from '../../core/relays/own';
import { NotificationSettings } from '../components/NotificationSettings';
import { RelayListBox } from '../components/RelayListBox';
import { MediaServersSection } from '../media/MediaServersSection';
import { getTheme, setTheme, applyTheme, type Theme } from '../../core/store/theme';
import { getWideLayout } from '../../core/store/settings';
import type { SettingsFile } from '../../core/store/transfer';
import { useBlocks, useMutes, useProfile } from '../feed/hooks';
import { removeBlock } from '../../core/store/blocks';
import { addMute, removeMute } from '../../core/store/mutes';
import { publishMuteList, publishRelayList, resetRelayList } from '../../core/events/lists';
import { runListAction } from '../../core/events/listAction';
import { versionLabel } from '../../core/build';
import { useListActionConfirm } from '../context/ListActionContext';
import { encodePubkey, truncateNpub } from '../../core/keys';
import { getLockAfter, setLockAfter, type LockAfter, getOpenIn, setOpenIn, getRightClick, setRightClick, getPageComments, setPageComments, getMarkPages, setMarkPages, getWotEnabled, setWotEnabled, type OpenIn } from '../../core/store/settings';
import { getSpamFilterEnabled, setSpamFilterEnabled } from '../../core/store/spamFilter';

interface RelayStatus {
  url: string;
  connected: boolean;
  connecting: boolean;
  authenticated: boolean;
}

// From CONNECTED up the connection is open: the higher ones only say how far signing in to the relay has got.
export function relayStatusFlags(status: number): { connected: boolean; connecting: boolean; authenticated: boolean } {
  return {
    connected:     status >= NDKRelayStatus.CONNECTED,
    connecting:    status === NDKRelayStatus.CONNECTING || status === NDKRelayStatus.RECONNECTING || status === NDKRelayStatus.FLAPPING,
    authenticated: status === NDKRelayStatus.AUTHENTICATED,
  };
}

function normalizeUrl(url: string): string {
  try {
    return new URL(url).href;
  } catch {
    return url.endsWith('/') ? url : `${url}/`;
  }
}

function StatusDot({ connected, connecting, authenticated }: { connected: boolean; connecting: boolean; authenticated: boolean }) {
  if (authenticated) return <IconShieldCheck size={12} className="text-green-500 shrink-0" aria-label="Connected and signed in" />;
  const [label, color] = connected ? ['Connected', 'bg-green-500']
    : connecting ? ['Connecting', 'bg-amber-400 animate-pulse']
    : ['Not connected', 'bg-zinc-300 dark:bg-zinc-600'];
  return <span role="img" aria-label={label} title={label} className={`w-2 h-2 rounded-full shrink-0 ${color}`} />;
}

function UserListRow({ pubkey, actionLabel, actionIcon: ActionIcon, onAction }: {
  pubkey: string;
  actionLabel: string;
  actionIcon: React.ElementType;
  onAction: () => void;
}) {
  const profile = useProfile(pubkey);
  const npub = encodePubkey(pubkey);
  const display = profile?.displayName ?? profile?.name ?? truncateNpub(npub);
  return (
    <li className="flex items-center gap-2 py-1.5">
      {profile?.image
        ? <img src={profile.image} alt="" className="w-7 h-7 rounded-full object-cover shrink-0" />
        : <span className="w-7 h-7 rounded-full bg-zinc-200 dark:bg-zinc-700 shrink-0" />
      }
      <span className="flex-1 text-sm truncate">{display}</span>
      <button
        onClick={onAction}
        title={actionLabel}
        className="flex items-center gap-1 text-xs text-zinc-400 hover:text-red-500 transition-colors shrink-0"
      >
        <ActionIcon size={13} />
        {actionLabel}
      </button>
    </li>
  );
}

function RwToggle({ active, label, onClick }: { active: boolean; label: string; onClick: () => void }) {
  return (
    <button
      onClick={onClick}
      title={`Toggle ${label}`}
      className={`text-xs font-mono w-5 h-5 rounded flex items-center justify-center transition-colors shrink-0 ${
        active
          ? 'text-green-600 dark:text-green-400 bg-green-50 dark:bg-green-900/20'
          : 'text-zinc-300 dark:text-zinc-600'
      }`}
    >
      {label}
    </button>
  );
}

type SecMode = 'changePassword' | 'exportNcryptsec' | 'revealNsec' | 'moveToPhone';

function AccountSecuritySection() {
  const { session, changePassword, revealNsec, exportNcryptsec } = useAccount();
  const [mode, setMode] = useState<SecMode | null>(null);
  const [oldPw, setOldPw] = useState('');
  const [newPw, setNewPw] = useState('');
  const [confirmPw, setConfirmPw] = useState('');
  const [verifyPw, setVerifyPw] = useState('');
  const [result, setResult] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const [isError, setIsError] = useState(false);
  const [lockAfter, setLockAfterState] = useState<LockAfter>(15);
  useEffect(() => { void getLockAfter().then(setLockAfterState); }, []);

  if (session.status !== 'unlocked') return null;

  const close = () => {
    setMode(null);
    setOldPw(''); setNewPw(''); setConfirmPw('');
    setVerifyPw(''); setResult(''); setMsg('');
    setIsError(false); setBusy(false);
  };

  const handleChangePassword = async () => {
    if (!oldPw) { setMsg('Enter old password'); setIsError(true); return; }
    if (newPw.length < 8) { setMsg('New password must be at least 8 characters'); setIsError(true); return; }
    if (newPw !== confirmPw) { setMsg('Passwords do not match'); setIsError(true); return; }
    setMsg(''); setBusy(true);
    try {
      await changePassword(oldPw, newPw);
      setMsg('Password changed'); setIsError(false);
      setTimeout(close, 2000);
    } catch (e) { setMsg(e instanceof Error && e.message === 'invalid tag' ? 'Wrong password' : 'Failed to change password'); setIsError(true); }
    finally { setBusy(false); }
  };

  const handleExport = async () => {
    if (!verifyPw) { setMsg('Enter your password'); setIsError(true); return; }
    setMsg(''); setBusy(true);
    try { setResult(await exportNcryptsec(verifyPw)); }
    catch (e) { setMsg(e instanceof Error && e.message === 'invalid tag' ? 'Wrong password' : 'Export failed'); setIsError(true); }
    finally { setBusy(false); }
  };

  const handleReveal = async () => {
    if (!verifyPw) { setMsg('Enter your password'); setIsError(true); return; }
    setMsg(''); setBusy(true);
    try { setResult(await revealNsec(verifyPw)); }
    catch (e) { setMsg(e instanceof Error && e.message === 'invalid tag' ? 'Wrong password' : 'Reveal failed'); setIsError(true); }
    finally { setBusy(false); }
  };

  return (
    <section className="px-4 py-4 border-b border-zinc-100 dark:border-zinc-800">
      <h2 className="text-xs font-semibold text-zinc-400 uppercase tracking-wide mb-3">Account security</h2>
      {mode === null ? (
        <div className="space-y-0.5">
          <button onClick={() => setMode('changePassword')} className="flex items-center gap-2 w-full py-2 text-sm text-left"><IconLock size={14} className="text-zinc-400 shrink-0" />Change password</button>
          {session.privkey ? <>
          <button onClick={() => setMode('exportNcryptsec')} className="flex items-center gap-2 w-full py-2 text-sm text-left"><IconLock size={14} className="text-zinc-400 shrink-0" />Export encrypted key (ncryptsec)</button>
          <button onClick={() => setMode('revealNsec')} className="flex items-center gap-2 w-full py-2 text-sm text-left"><IconEyeOff size={14} className="text-zinc-400 shrink-0" />Reveal secret key (nsec)</button>
          <button onClick={() => setMode('moveToPhone')} className="flex items-center gap-2 w-full py-2 text-sm text-left"><IconDeviceMobile size={14} className="text-zinc-400 shrink-0" />Move this key to your phone (Amber)</button>
          </> : (
            <p className="py-2 text-xs text-zinc-400">The secret key of this account is in your signer app. To keep it in Nostru again, choose Add account, Import key.</p>
          )}
          <div className="pt-2">
            <span className="text-sm">Lock Nostru after</span>
            <p className="text-xs text-zinc-400 mt-0.5">When nobody uses the computer, or when its screen locks</p>
            <div className="mt-2 flex rounded-lg border border-zinc-200 dark:border-zinc-700 p-0.5 gap-0.5">
              {([[5, '5 min'], [15, '15 min'], [60, '1 hour'], [0, 'Never']] as const).map(([minutes, label]) => (
                <button
                  key={minutes}
                  type="button"
                  aria-pressed={lockAfter === minutes}
                  onClick={() => { setLockAfterState(minutes); void setLockAfter(minutes); }}
                  className={`flex-1 px-2 py-1 rounded-md text-xs transition-colors ${lockAfter === minutes ? 'bg-accent text-white' : 'text-zinc-500 hover:text-zinc-700 dark:hover:text-zinc-300'}`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
        </div>
      ) : (
        <div className="space-y-3">
          <button onClick={close} className="text-xs text-accent hover:underline">&larr; Back</button>
          {mode === 'moveToPhone' ? <MoveToPhone /> : mode === 'changePassword' ? (
            <>
              <PasswordInput label="Old password" value={oldPw} onChange={setOldPw} />
              <PasswordInput label="New password" value={newPw} onChange={setNewPw} placeholder="Min. 8 characters" />
              <PasswordInput label="Confirm new password" value={confirmPw} onChange={setConfirmPw} />
              {msg && <p className={`text-xs ${isError ? 'text-red-500' : 'text-green-600 dark:text-green-400'}`}>{msg}</p>}
              <button onClick={() => void handleChangePassword()} disabled={busy} className="w-full py-2 rounded-lg bg-accent text-white text-xs font-medium hover:bg-accent/90 disabled:opacity-50 transition-colors">
                {busy ? 'Encrypting...' : 'Change password'}
              </button>
            </>
          ) : result ? (
            <>
              <p className="text-xs font-mono break-all select-all border border-zinc-200 dark:border-zinc-700 rounded-lg px-3 py-2 bg-zinc-50 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300">{result}</p>
              {mode === 'revealNsec' && <p className="text-xs text-amber-600 dark:text-amber-400">Keep this secret. Anyone with this key controls your account.</p>}
              <button onClick={() => { void navigator.clipboard.writeText(result); }} className="w-full py-2 rounded-lg border border-zinc-200 dark:border-zinc-700 text-xs hover:bg-zinc-50 dark:hover:bg-zinc-800 transition-colors">Copy</button>
            </>
          ) : (
            <>
              {mode === 'revealNsec' && <p className="text-xs text-amber-600 dark:text-amber-400">Your secret key gives full control over your account. Never share it.</p>}
              <PasswordInput label="Password" value={verifyPw} onChange={setVerifyPw} placeholder="Your account password" />
              {msg && <p className="text-xs text-red-500">{msg}</p>}
              <button onClick={() => void (mode === 'exportNcryptsec' ? handleExport() : handleReveal())} disabled={busy} className="w-full py-2 rounded-lg bg-accent text-white text-xs font-medium hover:bg-accent/90 disabled:opacity-50 transition-colors">
                {busy ? 'Verifying...' : mode === 'exportNcryptsec' ? 'Show ncryptsec' : 'Show nsec'}
              </button>
            </>
          )}
        </div>
      )}
    </section>
  );
}

export function SettingsScreen({ onOpenWallet, onOpenPermissions, onOpenHelp, narrow, wideLayout, onWideLayoutChange }: {
  onOpenWallet: () => void;
  onOpenPermissions: () => void;
  onOpenHelp: () => void;
  narrow: boolean;
  wideLayout: boolean;
  onWideLayoutChange: (v: boolean) => Promise<void>;
}) {
  const { ndk } = useNDK();
  const { session: settingsSession } = useAccount();
  const selfPubkey = (settingsSession.status === 'unlocked' || settingsSession.status === 'locked') ? settingsSession.account.pubkey : null;
  const [relays, setRelays] = useState<RelayConfig[]>([]);
  const [relayStatuses, setRelayStatuses] = useState<Map<string, RelayStatus>>(new Map());
  const [newRelay, setNewRelay] = useState('');
  const [addError, setAddError] = useState('');
  const [relayError, setRelayError] = useState('');
  const [relayListSent, setRelayListSent] = useState(false);
  const [listError, setListError] = useState('');
  const confirm = useListActionConfirm();
  const [theme, setThemeState] = useState<Theme>(
    () => document.documentElement.classList.contains('dark') ? 'dark' : 'light',
  );
  const [openIn, setOpenInState] = useState<OpenIn>('panel');
  const [rightClick, setRightClickState] = useState(true);
  const [pageComments, setPageCommentsState] = useState(false);
  const [markPages, setMarkPagesState] = useState(false);
  const [spamFilterState, setSpamFilterState] = useState(true);
  const [wotEnabledState, setWotEnabledState] = useState(true);
  const blocks = useBlocks();
  const mutes = useMutes();
  const blockedPubkeys = Array.from(blocks);
  const mutedPubkeys = Array.from(mutes);

  const loadSaved = useCallback(() => {
    getSavedRelays(selfPubkey).then(setRelays);
    getOpenIn().then(setOpenInState);
    getRightClick().then(setRightClickState);
    getPageComments().then(setPageCommentsState);
    getMarkPages().then(setMarkPagesState);
    getSpamFilterEnabled().then(setSpamFilterState);
    getWotEnabled().then(setWotEnabledState);
  }, [selfPubkey]);
  useEffect(loadSaved, [loadSaved]);

  useEffect(() => {
    if (!ndk) return;
    const poll = () => {
      const map = new Map<string, RelayStatus>();
      for (const { url } of relays) {
        const withSlash = normalizeUrl(url);
        const withoutSlash = withSlash.endsWith('/') ? withSlash.slice(0, -1) : withSlash;
        const relay = ndk.pool.relays.get(withSlash) ?? ndk.pool.relays.get(withoutSlash) ?? ndk.pool.relays.get(url);
        const status = relay?.status ?? -1;
        map.set(url, { url, ...relayStatusFlags(status) });
      }
      setRelayStatuses(map);
    };
    poll();
    const id = setInterval(poll, 2000);
    return () => clearInterval(id);
  }, [ndk, relays]);

  const handlePublishRelayList = useCallback(async () => {
    if (!ndk) return;
    setRelayError('');
    setRelayListSent(false);
    const current = await getSavedRelays(selfPubkey);
    try {
      await resetRelayList(ndk, current);
      setRelayListSent(true);
    } catch (err) {
      setRelayError(err instanceof Error ? err.message : 'Could not publish relay list');
    }
  }, [ndk, selfPubkey]);

  const handleAdd = useCallback(async () => {
    const trimmed = newRelay.trim();
    if (!trimmed) return;
    setAddError('');
    setRelayError('');
    try {
      new URL(trimmed);
    } catch {
      setAddError('Invalid URL');
      return;
    }
    if (!trimmed.startsWith('wss://') && !trimmed.startsWith('ws://')) {
      setAddError('Must start with wss:// or ws://');
      return;
    }
    if (relays.some(r => r.url === trimmed)) {
      setAddError('Already in list');
      return;
    }
    const newRelayCfg: RelayConfig = { url: trimmed, read: true, write: true };
    const updated = [...relays, newRelayCfg];
    setRelays(updated);
    setNewRelay('');
    await saveRelays(updated, selfPubkey);
    if (ndk) {
      ndk.addExplicitRelay(trimmed, undefined, true);
      publishRelayList(ndk, 'add', newRelayCfg).catch(() => {
        setRelayError('Saved on this device, not published');
      });
    }
  }, [newRelay, relays, ndk, selfPubkey]);

  const handleRemove = useCallback(async (url: string) => {
    setRelayError('');
    const updated = relays.filter(r => r.url !== url);
    setRelays(updated);
    await saveRelays(updated, selfPubkey);
    if (ndk) {
      ndk.pool.removeRelay(normalizeUrl(url));
      publishRelayList(ndk, 'remove', { url, read: false, write: false }).catch(() => {
        setRelayError('Saved on this device, not published');
      });
    }
  }, [relays, ndk, selfPubkey]);

  const handleToggleRead = useCallback(async (url: string) => {
    setRelayError('');
    const target = relays.find(r => r.url === url);
    if (!target) return;
    const updated = relays.map(r => r.url === url ? { ...r, read: !r.read } : r);
    const newCfg = { ...target, read: !target.read };
    setRelays(updated);
    await saveRelays(updated, selfPubkey);
    if (ndk) {
      publishRelayList(ndk, 'update', newCfg).catch(() => {
        setRelayError('Saved on this device, not published');
      });
    }
  }, [relays, ndk, selfPubkey]);

  const handleToggleWrite = useCallback(async (url: string) => {
    setRelayError('');
    const target = relays.find(r => r.url === url);
    if (!target) return;
    const updated = relays.map(r => r.url === url ? { ...r, write: !r.write } : r);
    const newCfg = { ...target, write: !target.write };
    setRelays(updated);
    await saveRelays(updated, selfPubkey);
    if (ndk) {
      publishRelayList(ndk, 'update', newCfg).catch(() => {
        setRelayError('Saved on this device, not published');
      });
    }
  }, [relays, ndk, selfPubkey]);

  const handleReset = useCallback(async () => {
    setRelayError('');
    const defaults = DEFAULT_RELAYS.map(url => ({ url, read: true, write: true }));
    if (ndk) {
      switchRelays(ndk, defaults.map(r => r.url));
      resetRelayList(ndk, defaults).catch(() => setRelayError('Saved on this device, not published'));
    }
    setRelays(defaults);
    await saveRelays(defaults, selfPubkey);
  }, [ndk, selfPubkey]);

  // The screen, the open connections and the theme follow what was just imported
  const handleImported = useCallback(async (file: SettingsFile) => {
    loadSaved();
    const imported = await getTheme();
    setThemeState(imported);
    applyTheme(imported);
    await onWideLayoutChange(await getWideLayout());
    if (!ndk || file.relays.length === 0) return;
    switchRelays(ndk, file.relays.map(r => r.url));
    setRelayError('Saved on this device, not published');
  }, [loadSaved, ndk, onWideLayoutChange]);

  const handleThemeToggle = useCallback(async () => {
    const next: Theme = document.documentElement.classList.contains('dark') ? 'light' : 'dark';
    setThemeState(next);
    applyTheme(next);
    await setTheme(next);
  }, []);

  const handleKeyDown = useCallback((e: React.KeyboardEvent) => {
    if (e.key === 'Enter') void handleAdd();
  }, [handleAdd]);

  const handleUnblock = useCallback(async (pubkey: string) => {
    if (!selfPubkey) return;
    await removeBlock(selfPubkey, pubkey);
  }, [selfPubkey]);

  const handleUnmute = useCallback(async (pubkey: string) => {
    if (!selfPubkey) return;
    await removeMute(selfPubkey, pubkey);
    if (ndk) await runListAction({
      publish: (force) => publishMuteList(ndk, 'remove', pubkey, force ? { force } : undefined),
      confirm,
      revert: () => { void addMute(selfPubkey, pubkey); },
      onError: setListError,
    });
  }, [ndk, selfPubkey, confirm]);

  const handleOpenInChange = useCallback(async (v: OpenIn) => {
    setOpenInState(v);
    await setOpenIn(v);
  }, []);

  const handleRightClickChange = useCallback(async (v: boolean) => {
    setRightClickState(v);
    await setRightClick(v);
  }, []);

  const handlePageCommentsChange = useCallback(async (v: boolean) => {
    setPageCommentsState(v);
    await setPageComments(v);
  }, []);

  const handleMarkPagesChange = useCallback(async (v: boolean) => {
    setMarkPagesState(v);
    await setMarkPages(v);
  }, []);

  const handleSpamFilterChange = useCallback(async (v: boolean) => {
    setSpamFilterState(v);
    await setSpamFilterEnabled(v);
  }, []);

  const handleWotEnabledChange = useCallback(async (v: boolean) => {
    setWotEnabledState(v);
    await setWotEnabled(v);
  }, []);

  return (
    <div className="h-full overflow-y-auto">
      <AccountSecuritySection />
      <section className="px-4 py-4 border-b border-zinc-100 dark:border-zinc-800">
        <h2 className="text-xs font-semibold text-zinc-400 uppercase tracking-wide mb-3">Appearance</h2>
        <button
          onClick={handleThemeToggle}
          className="flex items-center justify-between w-full py-2"
        >
          <span className="text-sm">Theme</span>
          <span className="flex items-center gap-1.5 text-xs text-zinc-500">
            {theme === 'dark' ? <IconMoon size={14} /> : <IconSun size={14} />}
            {theme === 'dark' ? 'Dark' : 'Light'}
          </span>
        </button>
        {!narrow && (
          <button
            onClick={() => void onWideLayoutChange(!wideLayout)}
            className="flex items-center justify-between w-full py-2"
          >
            <span className="text-sm">Wide layout (in a tab)</span>
            <span className={`w-8 h-4 rounded-full transition-colors relative ${wideLayout ? 'bg-accent' : 'bg-zinc-300 dark:bg-zinc-600'}`}>
              <span className={`absolute top-0.5 w-3 h-3 rounded-full bg-white shadow transition-transform ${wideLayout ? 'translate-x-4' : 'translate-x-0.5'}`} />
            </span>
          </button>
        )}
        <div className="flex items-center justify-between w-full py-2">
          <div>
            <span className="text-sm">Open Nostru in</span>
            <p className="text-xs text-zinc-400 mt-0.5">What a click on the Nostru icon opens</p>
          </div>
          <div className="flex rounded-lg border border-zinc-200 dark:border-zinc-700 p-0.5 gap-0.5 shrink-0 ml-4">
            {([['panel', 'Side panel'], ['tab', 'Tab']] as const).map(([value, label]) => (
              <button
                key={value}
                type="button"
                aria-pressed={openIn === value}
                onClick={() => void handleOpenInChange(value)}
                className={`px-2.5 py-1 rounded-md text-xs transition-colors ${openIn === value ? 'bg-accent text-white' : 'text-zinc-500 hover:text-zinc-700 dark:hover:text-zinc-300'}`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
        <button
          onClick={() => void handleRightClickChange(!rightClick)}
          role="switch"
          aria-checked={rightClick}
          className="flex items-center justify-between w-full py-2 text-left"
        >
          <div>
            <span className="text-sm">Post with a right click</span>
            <p className="text-xs text-zinc-400 mt-0.5">On web pages, the right-click menu has <strong>Post on Nostr with Nostru</strong></p>
          </div>
          <span className={`w-8 h-4 rounded-full transition-colors relative shrink-0 ml-4 ${rightClick ? 'bg-accent' : 'bg-zinc-300 dark:bg-zinc-600'}`}>
            <span className={`absolute top-0.5 w-3 h-3 rounded-full bg-white shadow transition-transform ${rightClick ? 'translate-x-4' : 'translate-x-0.5'}`} />
          </span>
        </button>
        <button
          onClick={() => void handlePageCommentsChange(!pageComments)}
          role="switch"
          aria-checked={pageComments}
          className="flex items-center justify-between w-full py-2 text-left"
        >
          <div>
            <span className="text-sm">Comments on web pages</span>
            <p className="text-xs text-zinc-400 mt-0.5">The Nostru icon, in green, and the side panel show what your network says about the page you are on, and what it highlighted there. Relays do not learn which pages you visit, only those whose comments you open</p>
          </div>
          <span className={`w-8 h-4 rounded-full transition-colors relative shrink-0 ml-4 ${pageComments ? 'bg-accent' : 'bg-zinc-300 dark:bg-zinc-600'}`}>
            <span className={`absolute top-0.5 w-3 h-3 rounded-full bg-white shadow transition-transform ${pageComments ? 'translate-x-4' : 'translate-x-0.5'}`} />
          </span>
        </button>
        {pageComments && (
          <button
            onClick={() => void handleMarkPagesChange(!markPages)}
            role="switch"
            aria-checked={markPages}
            className="flex items-center justify-between w-full py-2 pl-4 text-left"
          >
            <div>
              <span className="text-sm">Show highlights on the page</span>
              <p className="text-xs text-zinc-400 mt-0.5">Colors what your network highlighted as soon as you open a page. A site could find out that its text was colored. Off, you can still press <strong>Show on the page</strong> in the side panel</p>
            </div>
            <span className={`w-8 h-4 rounded-full transition-colors relative shrink-0 ml-4 ${markPages ? 'bg-accent' : 'bg-zinc-300 dark:bg-zinc-600'}`}>
              <span className={`absolute top-0.5 w-3 h-3 rounded-full bg-white shadow transition-transform ${markPages ? 'translate-x-4' : 'translate-x-0.5'}`} />
            </span>
          </button>
        )}
      </section>

      <NotificationSettings />

      <section className="px-4 py-4 border-b border-zinc-100 dark:border-zinc-800">
        <h2 className="text-xs font-semibold text-zinc-400 uppercase tracking-wide mb-3">Feed</h2>
        <button
          onClick={() => void handleWotEnabledChange(!wotEnabledState)}
          className="flex items-center justify-between w-full py-2"
        >
          <div>
            <span className="text-sm">Web of trust filter</span>
            <p className="text-xs text-zinc-400 mt-0.5">Shows people you follow, the people they follow, and one circle further</p>
          </div>
          <span className={`w-8 h-4 rounded-full transition-colors relative shrink-0 ml-4 ${wotEnabledState ? 'bg-accent' : 'bg-zinc-300 dark:bg-zinc-600'}`}>
            <span className={`absolute top-0.5 w-3 h-3 rounded-full bg-white shadow transition-transform ${wotEnabledState ? 'translate-x-4' : 'translate-x-0.5'}`} />
          </span>
        </button>
        <button
          onClick={() => void handleSpamFilterChange(!spamFilterState)}
          className="flex items-center justify-between w-full py-2"
        >
          <div>
            <span className="text-sm">Filter spam in Global feed</span>
            <p className="text-xs text-zinc-400 mt-0.5">Hides link-only posts and hashtag-stuffed notes</p>
          </div>
          <span className={`w-8 h-4 rounded-full transition-colors relative shrink-0 ml-4 ${spamFilterState ? 'bg-accent' : 'bg-zinc-300 dark:bg-zinc-600'}`}>
            <span className={`absolute top-0.5 w-3 h-3 rounded-full bg-white shadow transition-transform ${spamFilterState ? 'translate-x-4' : 'translate-x-0.5'}`} />
          </span>
        </button>
      </section>

      <section className="px-4 py-4 border-b border-zinc-100 dark:border-zinc-800">
        <div className="flex items-center justify-between mb-3">
          <h2 className="text-xs font-semibold text-zinc-400 uppercase tracking-wide">Relays</h2>
          <button
            onClick={handleReset}
            className="flex items-center gap-1 text-xs text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-300 transition-colors"
          >
            <IconRefresh size={12} /> Reset
          </button>
        </div>
        <p className="text-xs text-zinc-400 mb-2">Each account has its own relays. These are for the open one.</p>

        <ul className="space-y-1 mb-3">
          {relays.map(({ url, read, write }) => {
            const entry = relayStatuses.get(url);
            return (
              <li key={url} className="flex items-center gap-1.5 py-1">
                <StatusDot
                  connected={entry?.connected ?? false}
                  connecting={entry?.connecting ?? false}
                  authenticated={entry?.authenticated ?? false}
                />
                <span className="flex-1 text-xs font-mono text-zinc-600 dark:text-zinc-400 truncate">{url}</span>
                <RwToggle active={read} label="R" onClick={() => void handleToggleRead(url)} />
                <RwToggle active={write} label="W" onClick={() => void handleToggleWrite(url)} />
                <button
                  onClick={() => void handleRemove(url)}
                  className="text-zinc-300 dark:text-zinc-600 hover:text-red-500 transition-colors shrink-0"
                  aria-label="Remove relay"
                >
                  <IconTrash size={13} />
                </button>
              </li>
            );
          })}
        </ul>

        <div className="flex gap-2">
          <input
            value={newRelay}
            onChange={e => { setNewRelay(e.target.value); setAddError(''); }}
            onKeyDown={handleKeyDown}
            placeholder="wss://relay.example.com"
            className="flex-1 px-2 py-1.5 text-xs font-mono rounded border border-zinc-200 dark:border-zinc-700 bg-transparent focus:outline-none focus:ring-1 focus:ring-accent"
          />
          <button
            onClick={() => void handleAdd()}
            className="px-2 py-1.5 rounded bg-accent text-white text-xs flex items-center gap-1 hover:bg-accent/90 transition-colors"
          >
            <IconPlus size={13} /> Add
          </button>
        </div>
        {addError && <p className="text-xs text-red-500 mt-1">{addError}</p>}
        {relayListSent && !relayError && <p className="mt-1 text-xs text-green-600 dark:text-green-400">Relay list published</p>}
        {relayError && (
          <div className="mt-1 flex items-center gap-2">
            <p className="text-xs text-amber-600 dark:text-amber-400">{relayError}</p>
            <button
              type="button"
              onClick={() => void handlePublishRelayList()}
              className="text-xs text-purple-600 underline dark:text-purple-400"
            >
              Publish relay list
            </button>
          </div>
        )}
        {selfPubkey && <RelayListBox pubkey={selfPubkey} byButton onUsed={loadSaved} />}
      </section>

      {selfPubkey && <MediaServersSection pubkey={selfPubkey} />}

      <SettingsTransfer pubkey={selfPubkey} onImported={handleImported} />

      <section className="px-4 py-4 border-b border-zinc-100 dark:border-zinc-800">
        <h2 className="text-xs font-semibold text-zinc-400 uppercase tracking-wide mb-3">More</h2>
        <button
          onClick={onOpenWallet}
          className="w-full text-left py-2 text-sm hover:text-accent transition-colors"
        >
          Wallet
        </button>
        <button
          onClick={onOpenPermissions}
          className="w-full text-left py-2 text-sm hover:text-accent transition-colors"
        >
          Connected sites
        </button>
        <button
          onClick={onOpenHelp}
          className="w-full text-left py-2 text-sm hover:text-accent transition-colors"
        >
          Help &amp; docs
        </button>
        <a
          href="https://nostru.net"
          target="_blank"
          rel="noopener noreferrer"
          className="flex items-center justify-between w-full py-2 text-sm hover:text-accent transition-colors"
        >
          <span>Get your name@nostru.net</span>
          <span className="text-xs text-zinc-400">nostru.net</span>
        </a>
      </section>

      {blockedPubkeys.length > 0 && (
        <section className="px-4 py-4 border-b border-zinc-100 dark:border-zinc-800">
          <h2 className="text-xs font-semibold text-zinc-400 uppercase tracking-wide mb-3">
            Blocked users ({blockedPubkeys.length})
          </h2>
          <ul className="space-y-0.5">
            {blockedPubkeys.map(pk => (
              <UserListRow
                key={pk}
                pubkey={pk}
                actionLabel="Unblock"
                actionIcon={IconShieldOff}
                onAction={() => void handleUnblock(pk)}
              />
            ))}
          </ul>
        </section>
      )}

      {mutedPubkeys.length > 0 && (
        <section className="px-4 py-4">
          <h2 className="text-xs font-semibold text-zinc-400 uppercase tracking-wide mb-3">
            Muted users ({mutedPubkeys.length})
          </h2>
          <ul className="space-y-0.5">
            {mutedPubkeys.map(pk => (
              <UserListRow
                key={pk}
                pubkey={pk}
                actionLabel="Unmute"
                actionIcon={IconEyeOff}
                onAction={() => void handleUnmute(pk)}
              />
            ))}
          </ul>
        </section>
      )}
      {listError && <p className="px-4 py-1 text-xs text-red-500">{listError}</p>}
      <p className="px-4 py-4 text-xs text-zinc-400 select-text">
        Nostru {versionLabel()}
      </p>
    </div>
  );
}
