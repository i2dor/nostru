import { useEffect, useState, useCallback } from 'react';
import { IconAdjustments, IconArrowUpRight, IconBell, IconFilter, IconPalette, IconPlus, IconSearch, IconServer, IconTrash, IconRefresh, IconChevronRight, IconEyeOff, IconShieldCheck, IconLock, IconDeviceMobile, IconUserOff, IconWorld } from '@tabler/icons-react';
import { NDKRelayStatus } from '@nostr-dev-kit/ndk';
import { PasswordInput } from '../components/PasswordInput';
import { SettingsTransfer } from '../components/SettingsTransfer';
import { MoveToPhone } from '../components/account-flows/MoveToPhone';
import { useAccount } from '../context/AccountContext';
import { addOwnRelay, useNDK } from '../../core/ndk';
import { plain } from '../../core/relays/others';
import { DEFAULT_RELAYS } from '../../core/ndk/config';
import { getSavedRelays, saveRelays, type RelayConfig } from '../../core/store/relays';
import { switchRelays } from '../../core/relays/own';
import { LooksSettings, TEXT_NAMES, THEME_NAMES, useLooks } from '../components/LooksSettings';
import { LevelSettings } from '../components/LevelChoice';
import { useGo, useView, type SettingsPage } from '../context/GoContext';
import { findFunctions, SETTINGS } from '../functions';
import { atLeast, LEVEL_NAMES } from '../../core/store/level';
import { useFeedRules } from '../feed/rules';
import { NotificationSettings } from '../components/NotificationSettings';
import { RelayListBox } from '../components/RelayListBox';
import { MediaServersSection } from '../media/MediaServersSection';
import { getTwoColumns, getWideLayout } from '../../core/store/settings';
import type { SettingsFile } from '../../core/store/transfer';
import { useBlocks, useMutes, useStoredFlag } from '../feed/hooks';
import { Switch } from '../components/Switch';
import { publishRelayList, resetRelayList } from '../../core/events/lists';
import { versionLabel } from '../../core/build';
import { ALL_SITES, askAccess, giveBack } from '../../core/access';
import { openUpdate } from '../../core/openPages';
import { fromStore } from '../../core/update/release';
import { getNotifyNumber, getNotifyPopups, getLockAfter, setLockAfter, type LockAfter, getOpenIn, setOpenIn, getRightClick, setRightClick, getPageComments, setPageComments, getMarkPages, setMarkPages, getWotEnabled, setWotEnabled, type OpenIn } from '../../core/store/settings';
import { FeedFilters } from '../components/FeedFilters';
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
      {mode === null ? (
        <div className="space-y-0.5">
          <button onClick={() => setMode('changePassword')} className="flex items-center gap-2 w-full py-2 text-sm text-left"><IconLock size={14} className="text-zinc-400 shrink-0" />Change password</button>
          {session.privkey ? <>
          <button onClick={() => setMode('exportNcryptsec')} className="flex items-center gap-2 w-full py-2 text-sm text-left"><IconLock size={14} className="text-zinc-400 shrink-0" />Export encrypted key (ncryptsec)</button>
          <button onClick={() => setMode('revealNsec')} className="flex items-center gap-2 w-full py-2 text-sm text-left"><IconEyeOff size={14} className="text-zinc-400 shrink-0" />Reveal secret key (nsec)</button>
          <button onClick={() => setMode('moveToPhone')} className="flex items-center gap-2 w-full py-2 text-sm text-left"><IconDeviceMobile size={14} className="text-zinc-400 shrink-0" />Move this key to your phone (Amber)</button>
          </> : (
            <p className="py-2 text-xs text-zinc-400">The secret key of this account is in your signer app. To keep it in Nostru again, choose Add account, Import key.
              The app decides when it asks you: what you allowed there for good, it signs at once. In Amber you can change that under <strong>Applications</strong>, Nostru.</p>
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

export const PAGE_NAMES: Record<SettingsPage, string> = {
  level: 'How much you see', looks: 'Appearance', account: 'Account and keys', notifications: 'Notifications',
  feed: 'Feed and filters', web: 'Web pages', servers: 'Relays and servers', people: 'Blocked and muted',
};
const PAGE_ICONS: Record<SettingsPage, typeof IconBell> = {
  level: IconAdjustments, looks: IconPalette, account: IconLock, notifications: IconBell, feed: IconFilter, web: IconWorld, servers: IconServer, people: IconUserOff,
};
const PAGES = Object.keys(PAGE_NAMES) as SettingsPage[];
const FOR_ALL: SettingsPage[] = ['level', 'looks', 'account', 'notifications']; // the others wait behind a button at the simple level
const LOCKS: Record<LockAfter, string> = { 5: 'Locks after 5 minutes', 15: 'Locks after 15 minutes', 60: 'Locks after an hour', 0: 'Never locks by itself' };
const MENU_AT = { top: 'on top', left: 'on the left', right: 'on the right' };
const howMany = (n: number, one: string, more = `${one}s`) => `${n.toLocaleString()} ${n === 1 ? one : more}`;

function SettingRow({ icon: Icon, name, now, onOpen }: { icon: typeof IconBell; name: string; now: string; onOpen: () => void }) {
  return (
    <button type="button" onClick={onOpen} className="flex w-full items-center gap-3.5 border-b border-zinc-100 px-4 py-3 text-left transition-colors hover:bg-zinc-50 dark:border-zinc-800 dark:hover:bg-zinc-900">
      <Icon size={19} className="shrink-0 text-zinc-400" />
      <span className="min-w-0 flex-1">
        <span className="block text-sm">{name}</span>
        <span className="block truncate text-xs text-zinc-400">{now}</span>
      </span>
      <IconChevronRight size={16} className="shrink-0 text-zinc-300 dark:text-zinc-600" />
    </button>
  );
}

// Every row says what is chosen now. page: null is the list of them
export function SettingsScreen({ page, onPage, narrow, wideLayout, onWideLayoutChange, twoColumns, onTwoColumnsChange }: {
  page: SettingsPage | null;
  onPage: (page: SettingsPage) => void;
  narrow: boolean;
  wideLayout: boolean;
  onWideLayoutChange: (v: boolean) => Promise<void>;
  twoColumns: boolean;
  onTwoColumnsChange: (v: boolean) => Promise<void>;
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
  const [openIn, setOpenInState] = useState<OpenIn>('panel');
  const [rightClick, setRightClickState] = useState(true);
  const [pageComments, setPageCommentsState] = useState(false);
  const [noAccess, setNoAccess] = useState(false);
  const [markPages, setMarkPagesState] = useState(false);
  const [spamFilterState, setSpamFilterState] = useState(true);
  const [wotEnabledState, setWotEnabledState] = useState(true);
  const blocks = useBlocks();
  const mutes = useMutes();
  const go = useGo();
  const view = useView();
  const looksNow = useLooks();
  const rules = useFeedRules();
  const number = useStoredFlag('settings', getNotifyNumber);
  const popups = useStoredFlag('settings', getNotifyPopups);
  const [lockAfter, setLockAfterState] = useState<LockAfter>(15);
  useEffect(() => { void getLockAfter().then(setLockAfterState); }, [page]);
  const [typed, setTyped] = useState('');
  const [all, setAll] = useState(false);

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
      addOwnRelay(ndk, trimmed);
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
      ndk.explicitRelayUrls = ndk.explicitRelayUrls.filter(own => plain(own) !== plain(url)); // or NDK goes on asking it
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

  // The screen and the open connections follow what was just imported
  const handleImported = useCallback(async (file: SettingsFile) => {
    loadSaved();
    await onWideLayoutChange(await getWideLayout());
    await onTwoColumnsChange(await getTwoColumns());
    if (!ndk || file.relays.length === 0) return;
    switchRelays(ndk, file.relays.map(r => r.url));
    setRelayError('Saved on this device, not published');
  }, [loadSaved, ndk, onWideLayoutChange, onTwoColumnsChange]);

  const handleKeyDown = useCallback((e: React.KeyboardEvent) => {
    if (e.key === 'Enter') void handleAdd();
  }, [handleAdd]);

  const handleOpenInChange = useCallback(async (v: OpenIn) => {
    setOpenInState(v);
    await setOpenIn(v);
  }, []);

  const handleRightClickChange = useCallback(async (v: boolean) => {
    setRightClickState(v);
    await setRightClick(v);
  }, []);

  const handlePageCommentsChange = useCallback(async (v: boolean) => {
    setNoAccess(false);
    if (v && !await askAccess(ALL_SITES)) { setNoAccess(true); return; }
    setPageCommentsState(v);
    await setPageComments(v);
    if (!v) await giveBack();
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

  if (page === null) {
    const connected = Array.from(relayStatuses.values()).filter(r => r.connected).length;
    const looks = looksNow?.looks;
    const now: Record<SettingsPage, string> = {
      level: view ? LEVEL_NAMES[view.level] : '',
      looks: looksNow && looks ? `${THEME_NAMES[looksNow.theme]}, ${TEXT_NAMES[looks.text].toLowerCase()} text, menu ${MENU_AT[looks.menu]}${looks.compact ? ', compact' : ''}` : '',
      account: LOCKS[lockAfter],
      notifications: `Number on the icon ${number ? 'on' : 'off'}, pop-ups ${popups ? 'on' : 'off'}`,
      feed: [wotEnabledState ? 'Your network' : 'Everyone', `spam ${spamFilterState ? 'hidden' : 'shown'}`, ...(rules.words.length > 0 ? [howMany(rules.words.length, 'hidden word')] : [])].join(', '),
      web: `Right click ${rightClick ? 'on' : 'off'}, comments ${pageComments ? 'on' : 'off'}`,
      servers: `${howMany(relays.length, 'relay')}, ${connected.toLocaleString()} connected`,
      people: `${blocks.size.toLocaleString()} blocked, ${mutes.size.toLocaleString()} muted`,
    };
    const complete = all || !view || atLeast(view.level, 'standard');
    const pages = complete ? PAGES : FOR_ALL;
    const searching = typed.trim() !== '';
    const found = searching ? findFunctions(typed, SETTINGS, 1) : [];
    return (
      <div className="h-full overflow-y-auto">
        <label className="mx-4 my-3 flex items-center gap-2 rounded-lg bg-zinc-100 px-3 py-1.5 dark:bg-zinc-800">
          <IconSearch size={15} className="shrink-0 text-zinc-400" />
          <input type="search" value={typed} onChange={e => setTyped(e.target.value)} placeholder="Find a setting" aria-label="Find a setting" className="min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-zinc-400" />
        </label>
        {searching ? (
          <div role="status">
            {found.map(f => <SettingRow key={f.label} icon={IconArrowUpRight} name={f.label} now={f.about} onOpen={() => { setTyped(''); go(f.target); }} />)}
            {found.length === 0 && <p className="px-4 py-8 text-center text-sm text-zinc-400">No setting has this name. Try another word.</p>}
          </div>
        ) : (
          <>
            {pages.map(p => <SettingRow key={p} icon={PAGE_ICONS[p]} name={PAGE_NAMES[p]} now={now[p]} onOpen={() => onPage(p)} />)}
            {!complete && <button type="button" onClick={() => setAll(true)} className="px-4 py-3 text-xs text-accent hover:underline">Show {PAGES.length - FOR_ALL.length} more</button>}
            <div className="space-y-1 px-4 py-4 text-sm">
              <button type="button" onClick={() => go({ to: 'screen', screen: 'help' })} className="block py-1 transition-colors hover:text-accent">Help &amp; docs</button>
              <a href="https://nostru.net" target="_blank" rel="noopener noreferrer" className="block py-1 transition-colors hover:text-accent">Get your name@nostru.net</a>
              <p className="select-text pt-2 text-xs text-zinc-400">Nostru {versionLabel()}</p>
              {!fromStore() && <button type="button" onClick={() => void openUpdate()} className="block py-1 text-xs text-accent hover:underline">Look for a new version</button>}
            </div>
          </>
        )}
      </div>
    );
  }

  return (
    <div className="h-full overflow-y-auto">
      {page === 'level' && <LevelSettings />}
      {page === 'account' && <AccountSecuritySection />}
      {page === 'looks' && <section className="px-4 py-4">
        <LooksSettings />
        {!narrow && (
          <Switch on={twoColumns} label="Two columns (in a tab)" onChange={v => void onTwoColumnsChange(v)}>
            What you open stands next to the list that you came from, when the window is wide enough
          </Switch>
        )}
        {!narrow && (
          <Switch on={wideLayout} label="Wide layout (in a tab)" onChange={v => void onWideLayoutChange(v)}>
            Nostru takes the whole width of the window. <strong>More</strong> in the menu does the same
          </Switch>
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
      </section>}

      {page === 'web' && <section className="px-4 py-4">
        <Switch on={rightClick} label="Post with a right click" onChange={v => void handleRightClickChange(v)}>
          On web pages, the right-click menu has <strong>Post on Nostr with Nostru</strong>
        </Switch>
        <Switch on={pageComments} label="Comments on web pages" onChange={v => void handlePageCommentsChange(v)}>
          The Nostru icon, in green, and the side panel show what your network says about the page you are on, and what it highlighted there. Relays do not learn which pages you visit, only those whose comments you open. Chrome asks you for access to websites when you turn this on
        </Switch>
        {noAccess && <p role="alert" className="pb-2 text-xs text-amber-600 dark:text-amber-400">Without access to websites this stays off.</p>}
        {pageComments && (
          <div className="pl-4">
            <Switch on={markPages} label="Show highlights on the page" onChange={v => void handleMarkPagesChange(v)}>
              Colors what your network highlighted as soon as you open a page. A site could find out that its text was colored. Off, you can still press <strong>Show on the page</strong> in the side panel
            </Switch>
          </div>
        )}
        <button type="button" onClick={() => go({ to: 'screen', screen: 'permissions' })} className="flex w-full items-center justify-between py-2 text-left text-sm transition-colors hover:text-accent">
          <span>Connected sites<span className="mt-0.5 block text-xs text-zinc-400">Sign in to websites with Nostru, and what each may do</span></span>
          <IconChevronRight size={16} className="shrink-0 text-zinc-400" />
        </button>
      </section>}

      {page === 'notifications' && <NotificationSettings />}

      {page === 'feed' && <section className="px-4 py-4">
        <Switch on={wotEnabledState} label="Web of trust filter" onChange={v => void handleWotEnabledChange(v)}>
          Shows people you follow, the people they follow, and one circle further
        </Switch>
        <Switch on={spamFilterState} label="Filter spam in Global feed" onChange={v => void handleSpamFilterChange(v)}>
          Hides link-only posts and hashtag-stuffed notes
        </Switch>
        <div className="mt-3"><FeedFilters /></div>
      </section>}

      {page === 'servers' && <><section className="px-4 py-4 border-b border-zinc-100 dark:border-zinc-800">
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

      {selfPubkey && <MediaServersSection pubkey={selfPubkey} />}</>}

      {page === 'account' && <SettingsTransfer pubkey={selfPubkey} onImported={handleImported} />}

      {page === 'people' && <section className="px-4 py-4">
        {([['Blocked users', blocks.size, 'blocked'], ['Muted users', mutes.size, 'muted']] as const).map(([label, count, screen]) => (
          <button key={label} type="button" onClick={() => go({ to: 'screen', screen })} className="flex w-full items-center justify-between py-2 text-left text-sm transition-colors hover:text-accent">
            <span>{label}</span>
            <span className="flex items-center gap-1 text-xs text-zinc-400">{count.toLocaleString()} <IconChevronRight size={14} /></span>
          </button>
        ))}
      </section>}
    </div>
  );
}
