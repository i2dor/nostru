import { useEffect, useMemo, useSyncExternalStore } from 'react';
import { useNDK } from '../../core/ndk';
import { badgesNow, loadBadges, watchBadges } from '../../core/badges/store';
import { badgesOf, type Held } from '../../core/badges/badges';
import { useConfiguredRelays } from '../feed/hooks';

const AGAIN_MS = 31 * 60 * 1000;

// Once, in the shell: keeps the badges of everyone up to date
export function useBadgeUpdates(): void {
  const { ndk } = useNDK();
  const relays = useConfiguredRelays();
  useEffect(() => {
    if (!ndk || !relays) return;
    const load = () => void loadBadges(ndk, relays).catch(() => { /* the next time */ });
    load();
    const timer = setInterval(load, AGAIN_MS);
    return () => clearInterval(timer);
  }, [ndk, relays]);
}

export function useBadgesOf(pubkey: string): Held[] {
  const state = useSyncExternalStore(watchBadges, badgesNow);
  return useMemo(() => badgesOf(state, pubkey), [state, pubkey]);
}
