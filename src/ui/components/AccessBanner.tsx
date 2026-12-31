import { useEffect, useState, useSyncExternalStore } from 'react';
import { IconLockOpen } from '@tabler/icons-react';
import { ALL_SITES, askAccess, askForSignIn, closedHost, hasAccess, onAccess, onClosedHost, patternOf, setClosedHost } from '../../core/access';
import { getPageComments, getSitesOn, setPageComments, setSitesOn } from '../../core/store/settings';

const THANKS_MS = 6000;
const MAIN = 'shrink-0 rounded-lg bg-accent px-3 py-1.5 font-medium text-white transition-colors hover:bg-accent/90';
const OTHER = 'shrink-0 text-zinc-500 transition-colors hover:text-zinc-800 dark:hover:text-zinc-200';

interface Missing { sites: boolean; comments: boolean }

// The functions that are on but cannot work, because Chrome gives no access: after an update, after bringing the settings
// from another computer, or when the user took the access away in Chrome
function useMissing(): Missing | null {
  const [missing, setMissing] = useState<Missing | null>(null);
  useEffect(() => {
    let gone = false;
    const look = async () => {
      const [sites, comments, access] = await Promise.all([getSitesOn(), getPageComments(), hasAccess(ALL_SITES)]);
      if (!gone) setMissing(!access && (sites || comments) ? { sites, comments } : null);
    };
    // A switch asks Chrome first and is turned on after it, so this never shows in between
    const start = () => void look().catch(() => { /* looked again at the next change */ });
    start();
    const stop = onAccess(start);
    const changed = (changes: Record<string, chrome.storage.StorageChange>) => { if ('settings' in changes) start(); };
    chrome.storage.local.onChanged.addListener(changed);
    return () => { gone = true; stop(); chrome.storage.local.onChanged.removeListener(changed); };
  }, []);
  return missing;
}

export function AccessBanner() {
  const missing = useMissing();
  const host = useSyncExternalStore(onClosedHost, closedHost);
  const [thanks, setThanks] = useState('');
  useEffect(() => {
    if (!thanks) return;
    const timer = setTimeout(() => setThanks(''), THANKS_MS);
    return () => clearTimeout(timer);
  }, [thanks]);

  const box = 'relative z-[60] flex shrink-0 flex-wrap items-center gap-x-3 gap-y-2 border-b border-amber-500/40 bg-amber-50 px-4 py-2 text-xs text-zinc-800 dark:bg-zinc-900 dark:text-zinc-100';
  const sign = <IconLockOpen size={16} className="shrink-0 text-amber-600 dark:text-amber-400" />;
  if (host) {
    return (
      <div role="status" data-find-ignore className={box}>
        {sign}
        <p className="min-w-[12rem] flex-1"><strong className="font-medium">{host}</strong> did not answer Nostru. Some servers answer only when you allow it.</p>
        <button type="button" onClick={() => void askAccess([patternOf(host)]).then(yes => { if (yes) { setClosedHost(null); setThanks(host); } })} className={MAIN}>Allow {host}</button>
        <button type="button" onClick={() => setClosedHost(null)} className={OTHER}>Not now</button>
      </div>
    );
  }
  if (thanks) return <p role="status" className={box}>{sign} Nostru can ask {thanks} now. Try again.</p>;
  if (!missing) return null;
  const what = [missing.sites && 'Sign in to websites', missing.comments && 'Comments on web pages'].filter(Boolean).join(' and ');
  const turnOff = async () => {
    if (missing.sites) await setSitesOn(false);
    if (missing.comments) await setPageComments(false);
  };
  return (
    <div role="status" data-find-ignore className={box}>
      {sign}
      <p className="min-w-[12rem] flex-1"><strong className="font-medium">{what}</strong> {missing.sites && missing.comments ? 'need' : 'needs'} access to websites. Nostru no longer has it by itself: you decide.</p>
      <button type="button" onClick={() => void (missing.sites ? askForSignIn() : askAccess(ALL_SITES))} className={MAIN}>Allow</button>
      <button type="button" onClick={() => void turnOff()} className={OTHER}>Turn off</button>
    </div>
  );
}
