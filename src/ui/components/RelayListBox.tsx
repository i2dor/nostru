import { useCallback, useEffect, useState } from 'react';
import { useNDK } from '../../core/ndk';
import { askRelay } from '../../core/events/askRelay';
import { findRelayList, isUp, sameRelays, switchRelays } from '../../core/relays/own';
import { isNewAccount } from '../../core/store/newAccount';
import { getSavedRelays, hasOwnRelays, relaysKey, saveRelays, type RelayConfig } from '../../core/store/relays';

const TRY_MS = 8000;
const shortName = (url: string) => url.replace(/^wss:\/\//, '').replace(/\/$/, '');
const mark = ({ read, write }: RelayConfig) => (read && write ? '' : read ? ' (read)' : ' (write)');

// The relay list that the account has on Nostr, with the choice to use it here. In the feed it comes up once, for an
// account whose relays were never set in Nostru. In Settings it opens with a button.
export function RelayListBox({ pubkey, byButton = false, onUsed }: { pubkey: string; byButton?: boolean; onUsed?: () => void }) {
  const { ndk } = useNDK();
  const [offer, setOffer] = useState<RelayConfig[] | null>(null);
  const [silent, setSilent] = useState<string[] | null>(null);
  const [looking, setLooking] = useState(false);
  const [message, setMessage] = useState('');

  useEffect(() => {
    setOffer(null);
    setMessage('');
    if (!ndk || byButton) return;
    let gone = false;
    void (async () => {
      if (await isNewAccount(pubkey) || await hasOwnRelays(pubkey)) return;
      const [list, current] = await Promise.all([findRelayList(ndk, pubkey), getSavedRelays(pubkey)]);
      if (gone || !Array.isArray(list) || await hasOwnRelays(pubkey)) return;
      if (sameRelays(list, current)) await saveRelays(current, pubkey);
      else if (!gone) setOffer(list);
    })().catch(() => { /* Settings has the same choice */ });
    // The question is over once the relays are set, here, in Settings or in another window
    const listener = (c: Record<string, chrome.storage.StorageChange>) => { if (relaysKey(pubkey) in c) setOffer(null); };
    chrome.storage.local.onChanged.addListener(listener);
    return () => { gone = true; chrome.storage.local.onChanged.removeListener(listener); };
  }, [ndk, pubkey, byButton]);

  // Tries each one, so that nobody moves to relays that are gone
  useEffect(() => {
    setSilent(null);
    if (!offer || !ndk) return;
    const answered = new Set(offer.map(r => r.url).filter(url => isUp(ndk, url)));
    const stops = offer.filter(r => !answered.has(r.url)).map(({ url }) => (
      askRelay(url, { kinds: [10002], authors: [pubkey] }, () => answered.add(url), () => answered.add(url))
    ));
    const timer = setTimeout(() => setSilent(offer.map(r => r.url).filter(url => !answered.has(url))), TRY_MS);
    return () => { clearTimeout(timer); for (const stop of stops) stop(); };
  }, [offer, ndk, pubkey]);

  const look = useCallback(async () => {
    if (!ndk) return;
    setLooking(true);
    setMessage('');
    const [list, current] = await Promise.all([findRelayList(ndk, pubkey), getSavedRelays(pubkey)]);
    setLooking(false);
    if (list === 'none') setMessage('This account has no relay list on Nostr.');
    else if (list === 'uncertain') setMessage('Too few relays answered. Try again in a moment.');
    else if (sameRelays(list, current)) setMessage('Nostru already uses the list that you have on Nostr.');
    else setOffer(list);
  }, [ndk, pubkey]);

  const use = async () => {
    if (!ndk || !offer) return;
    switchRelays(ndk, offer.map(r => r.url)); // first, because the feed starts again when the saved list changes
    await saveRelays(offer, pubkey);
    setOffer(null);
    onUsed?.();
  };

  const keep = async () => {
    if (!byButton) await saveRelays(await getSavedRelays(pubkey), pubkey); // the answer: it does not come up again
    setOffer(null);
  };

  if (!offer) {
    if (!byButton) return null;
    return (
      <div className="mt-2 text-xs">
        <button type="button" onClick={() => void look()} disabled={looking || !ndk} className="text-accent hover:underline disabled:opacity-40">
          {looking ? 'Looking for your list...' : 'Use my list from Nostr'}
        </button>
        {message && <p role="status" className="mt-1 text-zinc-500 dark:text-zinc-400">{message}</p>}
      </div>
    );
  }

  return (
    <div className={`${byButton ? 'mt-2' : 'm-3'} p-3 rounded-lg border border-zinc-200 dark:border-zinc-700 text-xs shrink-0`}>
      <p className="text-sm font-medium mb-1">This account has its own relays</p>
      <p className="text-zinc-500 dark:text-zinc-400 leading-relaxed mb-2">
        Its public list on Nostr names the relays below. Nostru now uses others for it, so you may miss posts and answers.
      </p>
      <ul className="mb-2 max-h-40 overflow-y-auto">
        {offer.map(relay => (
          <li key={relay.url} className="font-mono text-zinc-600 dark:text-zinc-300 truncate">
            {shortName(relay.url)}{mark(relay)}
            {silent?.includes(relay.url) && <span className="text-amber-600 dark:text-amber-400"> does not answer now</span>}
          </li>
        ))}
      </ul>
      {silent?.length === offer.length && (
        <p role="alert" className="text-amber-600 dark:text-amber-400 mb-2">None of them answers now, so your feed would stay empty.</p>
      )}
      <div className="flex gap-2">
        <button type="button" onClick={() => void use()} className="px-3 py-1.5 rounded bg-accent text-white hover:bg-accent/90 transition-colors">
          Use these relays
        </button>
        <button type="button" onClick={() => void keep()} className="px-3 py-1.5 rounded text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800">
          Keep the current ones
        </button>
      </div>
      {!byButton && <p className="mt-2 text-zinc-400">You can change this later in Settings, Relays and servers.</p>}
    </div>
  );
}
