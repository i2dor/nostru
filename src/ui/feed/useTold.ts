import { NDKEvent } from '@nostr-dev-kit/ndk';
import { useEffect, useMemo, useState } from 'react';
import type { NostrEvent } from 'nostr-tools';
import { useNDK } from '../../core/ndk';
import { getTold, toldKey } from '../../core/notify/told';

// What the background told the user about lately, as it comes
export function useTold(pubkey: string): NDKEvent[] {
  const { ndk } = useNDK();
  const [told, setTold] = useState<{ pubkey: string; events: NostrEvent[] }>({ pubkey: '', events: [] });
  useEffect(() => {
    if (!pubkey) return;
    let gone = false;
    const load = () => { void getTold(pubkey).then(events => { if (!gone) setTold({ pubkey, events }); }); };
    const onStored = (changes: Record<string, chrome.storage.StorageChange>) => { if (toldKey(pubkey) in changes) load(); };
    load();
    chrome.storage.session.onChanged.addListener(onStored);
    return () => { gone = true; chrome.storage.session.onChanged.removeListener(onStored); };
  }, [pubkey]);
  return useMemo(() => (told.pubkey === pubkey ? told.events.map(event => new NDKEvent(ndk ?? undefined, event)) : []), [told, pubkey, ndk]);
}
