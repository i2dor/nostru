import { useEffect, useState } from 'react';
import { NDKRelayStatus } from '@nostr-dev-kit/ndk';
import { useNDK } from '../../core/ndk';
import { MAX_OWN_RELAYS, safeRelay } from '../../core/dm/relays';
import { publishMessageRelays, UncertainRelaysError } from '../../core/events/lists';
import { getSavedRelays } from '../../core/store/relays';
import { useAccount } from '../context/AccountContext';
import { useOwnMessageRelays } from './hooks';

const shortName = (url: string) => url.replace(/^wss:\/\//, '').replace(/\/$/, '');

// Without a public list of message relays, nobody can send the user a private message of the new kind.
// It is published only when the user presses the button.
export function MessageRelaysBox({ onlyWhenMissing = false }: { onlyWhenMissing?: boolean }) {
  const { ndk } = useNDK();
  const { session } = useAccount();
  const pubkey = session.status === 'unlocked' ? session.account.pubkey : null;
  const { list, retry } = useOwnMessageRelays();
  const [editing, setEditing] = useState(false);
  const [choices, setChoices] = useState<string[]>([]);
  const [picked, setPicked] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const open = editing || list === 'none';

  useEffect(() => {
    if (!open || !ndk) return;
    let gone = false;
    void getSavedRelays(pubkey).then(saved => {
      if (gone) return;
      const now = Array.isArray(list) ? list : [];
      const mine = saved.map(r => safeRelay(r.url)).filter(url => url !== null);
      const up = new Set([...ndk.pool.relays.values()].filter(r => r.status >= NDKRelayStatus.CONNECTED).map(r => safeRelay(r.url)));
      setChoices([...new Set([...now, ...mine])]);
      setPicked(now.length ? now.slice(0, MAX_OWN_RELAYS) : mine.filter(url => up.has(url)).slice(0, MAX_OWN_RELAYS));
    });
    return () => { gone = true; };
  }, [open, ndk, list, pubkey]);

  if (onlyWhenMissing && list !== 'none') return null;

  if (!list) {
    return (
      <p className="px-4 py-2 text-xs text-zinc-400 border-b border-zinc-100 dark:border-zinc-800">
        Looking for the relays where you receive private messages...
      </p>
    );
  }

  if (list === 'uncertain') {
    return (
      <p className="px-4 py-2 text-xs text-zinc-400 border-b border-zinc-100 dark:border-zinc-800">
        Nostru could not find out where you receive private messages: too few relays answered.{' '}
        <button type="button" onClick={retry} className="text-accent hover:underline">Try again</button>
      </p>
    );
  }

  if (!open) {
    return (
      <p className="px-4 py-2 text-xs text-zinc-400 border-b border-zinc-100 dark:border-zinc-800">
        You receive messages at {(list as string[]).map(shortName).join(', ')}.{' '}
        <button type="button" onClick={() => setEditing(true)} className="text-accent hover:underline">Change</button>
      </p>
    );
  }

  const publish = async () => {
    if (!ndk || busy) return;
    setBusy(true);
    setError('');
    try {
      await publishMessageRelays(ndk, picked);
      setEditing(false);
    } catch (err) {
      setError(err instanceof UncertainRelaysError
        ? `Not enough relays answered (${err.responded}/${err.total}). Nothing was published. Settings, Relays and servers shows which ones are not connected.`
        : 'No relay took the list. Try again in a moment.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="m-3 p-3 rounded-lg border border-zinc-200 dark:border-zinc-700 text-xs shrink-0">
      <p className="text-sm font-medium mb-1">{list === 'none' ? 'Let people write to you privately' : 'Where you receive messages'}</p>
      <p className="text-zinc-500 dark:text-zinc-400 leading-relaxed mb-2">
        {list === 'none' && 'You have no list of message relays yet, so other apps cannot send you messages of the new, more private kind (NIP-17), and people cannot answer yours. '}
        Choose up to {MAX_OWN_RELAYS} relays. The list is public, your messages are not.
      </p>
      {choices.map(url => (
        <label key={url} className="flex items-center gap-2 py-0.5 font-mono text-zinc-600 dark:text-zinc-300">
          <input
            type="checkbox"
            checked={picked.includes(url)}
            disabled={!picked.includes(url) && picked.length >= MAX_OWN_RELAYS}
            onChange={e => setPicked(p => e.target.checked ? [...p, url] : p.filter(u => u !== url))}
          />
          <span className="truncate">{shortName(url)}</span>
        </label>
      ))}
      {error && <p role="alert" className="text-red-500 mt-1">{error}</p>}
      <div className="flex gap-2 mt-2">
        <button
          type="button"
          onClick={() => void publish()}
          disabled={busy || picked.length === 0}
          className="px-3 py-1.5 rounded bg-accent text-white hover:bg-accent/90 disabled:opacity-40 transition-colors"
        >
          {busy ? 'Publishing...' : 'Publish the list'}
        </button>
        {list !== 'none' && (
          <button type="button" onClick={() => { setEditing(false); setError(''); }} className="px-3 py-1.5 rounded text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800">Cancel</button>
        )}
      </div>
    </div>
  );
}
