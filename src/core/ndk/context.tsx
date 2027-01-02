import NDK from '@nostr-dev-kit/ndk';
import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { bytesToHex, derivePubkey } from '../keys';
import { createNDK } from './instance';
import { keepConnected } from './reconnect';
import { keepReadOnly } from './readOnly';
import { getSavedRelays, relaysKey } from '../store/relays';
import { holdLine } from '../remote/kept';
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
    let stopWatching: (() => void) | undefined;
    const phone = remote ? new RemoteNdkSigner(remote) : null;

    const pubkey = remote ? remote.pubkey : derivePubkey(privkey!);

    getSavedRelays(pubkey).then(relayConfigs => {
      if (cancelled) return;
      const instance = createNDK(phone ?? bytesToHex(privkey!), relayConfigs.map(r => r.url));
      instanceRef.current = instance;
      setNdk(instance);
      stopRetrying = keepConnected(instance);
      const take = keepReadOnly(instance, relayConfigs);
      const onChange = (changes: Record<string, unknown>, area: string) => { if (area === 'local' && relaysKey(pubkey) in changes) void getSavedRelays(pubkey).then(take); };
      chrome.storage.onChanged.addListener(onChange);
      stopWatching = () => chrome.storage.onChanged.removeListener(onChange);

      instance.connect().then(() => {
        if (!cancelled && instanceRef.current === instance) setConnected(true);
      }).catch(() => {
        if (!cancelled && instanceRef.current === instance) setConnected(true);
      });
    });

    return () => {
      cancelled = true;
      stopRetrying?.();
      stopWatching?.();
      instanceRef.current?.pool.relays.forEach(r => r.disconnect());
    };
  }, [privkey, remote]);

  // The phone answers sooner when the way to it is open already
  useEffect(() => (remote ? holdLine(remote) : undefined), [remote]);

  return <Ctx.Provider value={{ ndk, connected }}>{children}</Ctx.Provider>;
}

export function useNDK(): NDKContextValue {
  return useContext(Ctx);
}
