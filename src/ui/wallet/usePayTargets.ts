import { useEffect, useState } from 'react';
import type { NDKEvent, NDKKind } from '@nostr-dev-kit/ndk';
import { useNDK } from '../../core/ndk';
import { fetchLatestEvent, onPublished } from '../../core/events/fetch';
import { PAY_KIND, payTargets, type PayTarget } from '../../core/pay/targets';

const NOTHING: PayTarget[] = [];

// Where this person can be paid, as far as the relays know it. sure: each relay is asked when the first look finds nothing
export const usePayTargets = (pubkey: string, sure = false): PayTarget[] => usePayList(pubkey, sure) ?? NOTHING;

// null: no relay gave a list
export function usePayList(pubkey: string, sure = false): PayTarget[] | null {
  const { ndk } = useNDK();
  const [found, setFound] = useState<{ pubkey: string; targets: PayTarget[] } | null>(null);
  useEffect(() => {
    if (!ndk) return;
    let gone = false;
    ndk.fetchEvents({ kinds: [PAY_KIND as NDKKind], authors: [pubkey] }).then(async events => {
      let newest = [...events].reduce<Pick<NDKEvent, 'tags' | 'created_at'> | null>((a, b) => (a && (a.created_at ?? 0) >= (b.created_at ?? 0) ? a : b), null);
      let none = false; // enough relays answered, and none has one
      if (!newest && sure && !gone) {
        const result = await fetchLatestEvent(ndk, { kinds: [PAY_KIND as number], authors: [pubkey] });
        if (result.status === 'found') newest = result.event;
        none = result.status === 'not_found';
      }
      if (!gone && (newest || none)) setFound({ pubkey, targets: newest ? payTargets(newest.tags) : [] });
    }).catch(() => { /* then none is shown */ });
    const stop = onPublished((who, kind, event) => { if (who === pubkey && kind === PAY_KIND) setFound({ pubkey, targets: payTargets(event.tags) }); });
    return () => { gone = true; stop(); };
  }, [ndk, pubkey, sure]);
  return found?.pubkey === pubkey ? found.targets : null;
}

// The user's own list, to change it. 'unsure': too few relays answered to know it.
export function useOwnPayTargets(pubkey: string): { targets: PayTarget[] | null | 'unsure'; retry: () => void } {
  const { ndk } = useNDK();
  const [targets, setTargets] = useState<PayTarget[] | null | 'unsure'>(null);
  const [round, setRound] = useState(0);
  useEffect(() => {
    if (!ndk) return;
    let gone = false;
    setTargets(null);
    void fetchLatestEvent(ndk, { kinds: [PAY_KIND as number], authors: [pubkey] }).then(result => {
      if (!gone) setTargets(result.status === 'uncertain' ? 'unsure' : result.status === 'found' ? payTargets(result.event.tags) : []);
    });
    const stop = onPublished((who, kind, event) => { if (who === pubkey && kind === PAY_KIND) setTargets(payTargets(event.tags)); });
    return () => { gone = true; stop(); };
  }, [ndk, pubkey, round]);
  return { targets, retry: () => setRound(n => n + 1) };
}
