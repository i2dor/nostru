import { useEffect, useMemo, useSyncExternalStore } from 'react';
import { useNDK } from '../../core/ndk';
import { badgeRelays, badgesNow, followDisk, loadBadges, watchBadges } from '../../core/badges/store';
import { badgesOf, type Held } from '../../core/badges/badges';
import { fillRelays } from '../../core/badges/spread';
import { isMaker } from '../../core/feed/maker';
import { useAccount } from '../context/AccountContext';
import { useConfiguredRelays } from '../feed/hooks';

const AGAIN_MS = 31 * 60 * 1000;

// Once, in the shell: keeps the badges of everyone up to date
export function useBadgeUpdates(): void {
  const { ndk } = useNDK();
  const relays = useConfiguredRelays();
  const { session } = useAccount();
  const maker = session.status === 'unlocked' && isMaker(session.account.pubkey);
  useEffect(followDisk, []);
  useEffect(() => {
    if (!ndk || !relays) return;
    const load = () => {
      void loadBadges(ndk, relays).catch(() => { /* the next time */ });
      if (maker) void fillRelays(badgeRelays(relays)).catch(() => { /* the next time */ });
    };
    load();
    const timer = setInterval(load, AGAIN_MS);
    return () => clearInterval(timer);
  }, [ndk, relays, maker]);
}

export function useBadgesOf(pubkey: string): Held[] {
  const state = useSyncExternalStore(watchBadges, badgesNow);
  return useMemo(() => badgesOf(state, pubkey), [state, pubkey]);
}
