import { NDKRelayStatus, type default as NDK, type NDKRelay } from '@nostr-dev-kit/ndk';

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

interface Listening { subId: string; executeFilters?: object[]; items: Map<string, unknown> }
interface Line { openSubs: Map<string, Listening>; send: (message: string) => Promise<void> }

const lineOf = (relay: NDKRelay) => relay.connectivity as unknown as Line;

function askAgain(relay: NDKRelay, name: string): void {
  const open = lineOf(relay).openSubs.get(name);
  // After a sign-in NDK asks the same thing under another name
  if (!open || open.subId !== name || !open.executeFilters?.length || open.items.size === 0) return;
  void lineOf(relay).send(JSON.stringify(['REQ', name, ...open.executeFilters]));
}

const AGAIN_MS = [3000, 30_000, 120_000];
const refused = new WeakMap<Listening, number>();

// After a lost connection, such as when the computer slept, NDK opens the relay again but does not ask it anything: what
// was listening would hear nothing more, for as long as Nostru is open. The same when a relay ends a subscription by
// itself, for example because it wants a sign-in first, which NDK does meanwhile. Here the relay is asked again. This
// hangs on what NDK reports about its connections, since its events for them can lose those who listen to them.
export function keepListening(message: string, relay: NDKRelay, direction?: 'send' | 'recv'): void {
  if (message === 'connected') {
    const names = [...lineOf(relay).openSubs.keys()];
    queueMicrotask(() => { for (const name of names) askAgain(relay, name); }); // NDK takes messages only after this
  } else if (direction === 'recv' && message.startsWith('["CLOSED"')) {
    let name: string;
    try {
      name = (JSON.parse(message) as string[])[1];
    } catch {
      return;
    }
    const open = lineOf(relay).openSubs.get(name);
    const times = open ? refused.get(open) ?? 0 : AGAIN_MS.length;
    if (!open || times >= AGAIN_MS.length) return;
    refused.set(open, times + 1);
    setTimeout(() => askAgain(relay, name), AGAIN_MS[times]);
  }
}
