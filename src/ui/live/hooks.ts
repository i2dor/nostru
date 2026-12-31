import { useEffect, useRef } from 'react';
import { onAskToGoLive, takeAskToGoLive } from '../../core/store/onAir';
import { useNDK } from '../../core/ndk';
import { lendAccount } from './studio';

// Someone pressed "Go live" in the side panel
export function useAskToGoLive(inTab: boolean, open: () => void): void {
  const go = useRef(open);
  go.current = open;
  useEffect(() => {
    if (!inTab) return;
    const look = () => { void takeAskToGoLive().then(asked => { if (asked) go.current(); }); };
    look();
    return onAskToGoLive(look);
  }, [inTab]);
}

// While this account is open, its live can be announced and ended
export function useLentAccount(pubkey: string): void {
  const { ndk } = useNDK();
  useEffect(() => lendAccount(ndk, pubkey), [ndk, pubkey]);
}
