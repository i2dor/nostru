import { NDKRelayStatus, type default as NDK } from '@nostr-dev-kit/ndk';

const RETRY_MS = 20_000;

// NDK gives up on a relay whose first connection fails, and after one failed reconnection. This tries again
// for as long as Nostru is open. Relays that NDK is still working on are left alone.
export function keepConnected(ndk: NDK): () => void {
  const timer = setInterval(() => {
    for (const relay of ndk.pool.relays.values()) {
      if (relay.status === NDKRelayStatus.DISCONNECTED) relay.connect().catch(() => { /* tried again next time */ });
    }
  }, RETRY_MS);
  return () => clearInterval(timer);
}
