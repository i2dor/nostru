import { useState } from 'react';
import { IconLock, IconWorld } from '@tabler/icons-react';
import { closeOwnList, readOwnList } from '../../core/events/lists';
import type { OwnList } from '../../core/store/ownLists';
import { useNDK } from '../../core/ndk';
import { useSeenList } from '../feed/hooks';

const SAYS: Record<OwnList, (n: number) => string> = {
  mutes: n => (n === 1 ? 'Everyone can see one person that you muted.' : `Everyone can see ${n} people that you muted.`),
  bookmarks: n => (n === 1 ? 'Everyone can see one post that you saved.' : `Everyone can see ${n} posts that you saved.`),
};

// Who can read the list. Older versions of Nostru, and some apps, leave it open for everyone.
export function OpenItems({ pubkey, list }: { pubkey: string; list: OwnList }) {
  const { ndk } = useNDK();
  const seen = useSeenList(pubkey, list);
  const [busy, setBusy] = useState(false);
  const [looked, setLooked] = useState(false);
  const [error, setError] = useState('');
  const act = async (what: () => Promise<void>, failed: string) => {
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      await what();
    } catch (e) {
      setError(e instanceof Error && e.message ? e.message : failed);
    } finally {
      setBusy(false);
    }
  };
  const look = 'text-accent hover:underline disabled:opacity-50';
  const line = 'mb-3 flex flex-wrap items-center gap-x-1.5 gap-y-1 text-xs text-zinc-400';
  if (!seen) {
    return (
      <p className={line}>
        <span>{looked ? 'Your relays do not have this list, or too few of them answered.' : 'Nostru has not looked at this list on your relays yet, so it cannot say who can read it.'}</span>
        <button type="button" disabled={busy || !ndk} onClick={() => void act(async () => { await readOwnList(ndk!, list); setLooked(true); }, 'Your relays do not answer.')} className={look}>{busy ? 'One moment...' : 'Look now'}</button>
        {error && <span role="alert" className="text-red-500">{error}</span>}
      </p>
    );
  }
  if (seen.open === 0) return <p className={line}><IconLock size={13} className="shrink-0" /> Only you can read this list.</p>;
  return (
    <div className="mb-3 space-y-1.5 rounded-lg border border-zinc-200 dark:border-zinc-700 px-3 py-2 text-xs leading-relaxed text-zinc-500">
      <p className="flex items-center gap-1.5"><IconWorld size={14} className="shrink-0" /> {SAYS[list](seen.open)}</p>
      <p>Made private, only you can read them, here and in apps that know private lists. A relay may keep the old list.</p>
      <button type="button" onClick={() => void act(() => closeOwnList(ndk!, list), 'Could not change the list.')} disabled={busy || !ndk} className={look}>{busy ? 'One moment...' : 'Make them private'}</button>
      {error && <p role="alert" className="text-red-500">{error}</p>}
    </div>
  );
}
