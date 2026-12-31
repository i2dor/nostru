import { useEffect, useState } from 'react';
import { NDKEvent } from '@nostr-dev-kit/ndk';
import type { NostrEvent } from 'nostr-tools';
import { IconSpeakerphone } from '@tabler/icons-react';
import { useNDK } from '../../core/ndk';
import { badgeRelays } from '../../core/badges/store';
import { askAccess, GITHUB } from '../../core/access';
import { isMaker } from '../../core/feed/maker';
import { checkPublished } from '../../core/update/install';
import { pageOf, releaseEvent, spreadRelease, tellRelease } from '../../core/update/release';
import { useNav } from '../context/NavContext';
import { useConfiguredRelays } from '../feed/hooks';
import { isUntold, useRelease } from './hooks';

// Only the account that makes Nostru sees these two. The line shows when this version is newer than the last one told.
export function TellReleaseLine({ pubkey }: { pubkey: string }) {
  const { release, sure } = useRelease();
  const { push, current } = useNav();
  const relays = useConfiguredRelays();
  const maker = isMaker(pubkey);
  useEffect(() => { if (maker && sure && relays) void spreadRelease(badgeRelays(relays)).catch(() => { /* the next time */ }); }, [maker, sure, relays]);
  if (!maker || !sure || !isUntold(release) || current.view === 'tell-release') return null;
  return (
    <button type="button" onClick={() => push({ view: 'tell-release' })} className="flex shrink-0 items-center gap-2 border-b border-zinc-100 px-4 py-2 text-left text-xs text-accent transition-colors hover:bg-accent/5 dark:border-zinc-800">
      <IconSpeakerphone size={15} className="shrink-0" /> Nobody knows about {chrome.runtime.getManifest().version} yet. Tell the users
    </button>
  );
}

export function TellRelease() {
  const { ndk } = useNDK();
  const relays = useConfiguredRelays();
  const { release } = useRelease();
  const { version } = chrome.runtime.getManifest();
  const [news, setNews] = useState('');
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [done, setDone] = useState('');
  const told = release?.version === version;

  const tell = async () => {
    if (!ndk || !relays || busy) return;
    setError('');
    setDone('');
    if (!await askAccess(GITHUB)) { setError('Nostru compares the archive on GitHub first, and needs access to it.'); return; }
    try {
      setBusy('Comparing the archive on GitHub with this Nostru...');
      const hash = await checkPublished(version, share => setBusy(`Getting the archive from GitHub: ${Math.round(share * 100)}%`));
      setBusy('Waiting for your signature...');
      const event = new NDKEvent(ndk, { ...releaseEvent({ version, hash, news }), created_at: Math.floor(Date.now() / 1000) });
      await event.sign();
      setBusy('Sending...');
      const missing = await tellRelease(badgeRelays(relays), event.rawEvent() as NostrEvent);
      setDone(missing.length === 0 ? 'All relays have it.' : `Not yet at ${missing.map(url => new URL(url).hostname).join(', ')}: Nostru tries again by itself.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not tell the users');
    } finally { setBusy(''); }
  };

  return (
    <div className="h-full space-y-4 overflow-y-auto px-4 py-4 text-sm">
      <p>Everyone with an older Nostru sees a line with an <strong>Update</strong> button for {version}.</p>
      <p className="text-xs leading-relaxed text-zinc-500 dark:text-zinc-400">
        Publish the version <a href={pageOf(version)} target="_blank" rel="noopener noreferrer" className="text-accent hover:underline">on GitHub</a> first.
        Nostru gets the archive from there, checks that it holds the same files as the Nostru that runs here, and signs its SHA-256 with your key.
      </p>
      {told && !done && <p className="text-xs text-zinc-500">Told already{release?.news ? `: ${release.news}` : ''}. Send it again to change the text.</p>}
      <label className="block space-y-1">
        <span className="text-xs text-zinc-500">What is new, in one sentence</span>
        <textarea value={news} onChange={e => setNews(e.target.value)} maxLength={200} rows={2} placeholder="Search finds people by name."
          className="w-full rounded-lg border border-zinc-200 bg-transparent px-3 py-2 focus:outline-none focus:ring-1 focus:ring-accent dark:border-zinc-700" />
      </label>
      <button type="button" onClick={() => void tell()} disabled={!!busy || !ndk || !relays} className="rounded-lg bg-accent px-4 py-2 text-xs font-medium text-white transition-colors hover:bg-accent/90 disabled:opacity-50">Tell the users</button>
      {busy && <p className="text-xs text-zinc-500">{busy}</p>}
      {done && <p role="status" className="text-xs text-green-600 dark:text-green-400">Sent. {done}</p>}
      {error && <p role="alert" className="text-xs text-red-500">{error}</p>}
    </div>
  );
}
