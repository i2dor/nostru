import { useCallback, useEffect, useState } from 'react';
import type { NostrEvent } from 'nostr-tools';
import { IconBroadcast } from '@tabler/icons-react';
import { useNDK } from '../../core/ndk';
import { readLive } from '../../core/events/live';
import { clearOnAir, getOnAir, isOnAir } from '../../core/store/onAir';
import { useNav } from '../context/NavContext';
import { endAnnounced } from './studio';

const LOOK_MS = 30_000;

// The tab of a live was closed without ending it: others still see it announced
function StillAnnounced({ pubkey }: { pubkey: string }) {
  const { ndk } = useNDK();
  const [left, setLeft] = useState<NostrEvent | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const look = useCallback(async () => {
    const event = await getOnAir(pubkey);
    if (event && !await isOnAir()) {
      if (readLive(event)?.status === 'live') { setLeft(event); return; }
      await clearOnAir(pubkey); // it counts as over by now
    }
    setLeft(null);
  }, [pubkey]);
  useEffect(() => {
    void look();
    const timer = setInterval(() => void look(), LOOK_MS);
    return () => clearInterval(timer);
  }, [look]);

  if (!left) return null;
  const end = async () => {
    if (!ndk || busy) return;
    setBusy(true);
    setError('');
    try {
      await endAnnounced(ndk, pubkey, left);
      setLeft(null);
    } catch {
      setError('No relay took it. Try again.');
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="space-y-1 border-b border-amber-200 bg-amber-50 px-4 py-2.5 text-xs dark:border-amber-800 dark:bg-amber-900/20">
      <p className="flex items-center gap-3">
        <span className="min-w-0 flex-1">Your last live is still announced, but its tab was closed.</span>
        <button type="button" onClick={() => void end()} disabled={busy || !ndk} className="shrink-0 text-accent hover:underline disabled:opacity-50">{busy ? 'One moment...' : 'Say that it is over'}</button>
      </p>
      {error && <p role="alert" className="text-red-500">{error}</p>}
    </div>
  );
}

export function GoLiveRow({ pubkey }: { pubkey: string }) {
  const { push } = useNav();
  return (
    <>
      <StillAnnounced pubkey={pubkey} />
      <div className="px-4 pt-3">
        <button type="button" onClick={() => push({ view: 'go-live' })} className="flex items-center gap-1.5 rounded-full bg-accent px-3 py-1.5 text-xs font-medium text-white transition-colors hover:bg-accent/90">
          <IconBroadcast size={14} /> Go live
        </button>
      </div>
    </>
  );
}
