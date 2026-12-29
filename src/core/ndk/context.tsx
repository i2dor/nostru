import NDK from '@nostr-dev-kit/ndk';
import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { bytesToHex, derivePubkey } from '../keys';
import { createNDK } from './instance';
import { keepConnected } from './reconnect';
import { getSavedRelays } from '../store/relays';
import { RemoteNdkSigner } from '../remote/ndkSigner';
import type { RemoteSession } from '../remote/signer';

interface NDKContextValue {
  ndk: NDK | null;
  connected: boolean;
}

const Ctx = createContext<NDKContextValue>({ ndk: null, connected: false });

export function NDKProvider({ children, privkey, remote }: { children: ReactNode; privkey: Uint8Array | null; remote: RemoteSession | null }) {
  const [ndk, setNdk] = useState<NDK | null>(null);
  const [connected, setConnected] = useState(false);
  const instanceRef = useRef<NDK | null>(null);

  useEffect(() => {
    if (!privkey && !remote) {
      instanceRef.current?.pool.relays.forEach(r => r.disconnect());
      instanceRef.current = null;
      setNdk(null);
      setConnected(false);
      return;
    }

    let cancelled = false;
    let stopRetrying: (() => void) | undefined;
    const phone = remote ? new RemoteNdkSigner(remote) : null;

    getSavedRelays(remote ? remote.pubkey : derivePubkey(privkey!)).then(relayConfigs => {
      if (cancelled) return;
      const instance = createNDK(phone ?? bytesToHex(privkey!), relayConfigs.map(r => r.url));
      instanceRef.current = instance;
      setNdk(instance);
      stopRetrying = keepConnected(instance);

      instance.connect().then(() => {
        if (!cancelled && instanceRef.current === instance) setConnected(true);
      }).catch(() => {
        if (!cancelled && instanceRef.current === instance) setConnected(true);
      });
    });

    return () => {
      cancelled = true;
      stopRetrying?.();
      instanceRef.current?.pool.relays.forEach(r => r.disconnect());
    };
  }, [privkey, remote]);

  return <Ctx.Provider value={{ ndk, connected }}>{children}</Ctx.Provider>;
}

export function useNDK(): NDKContextValue {
  return useContext(Ctx);
}
