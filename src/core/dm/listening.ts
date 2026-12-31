import type NDK from '@nostr-dev-kit/ndk';
import type { NDKEvent } from '@nostr-dev-kit/ndk';
import type { NostrEvent } from 'nostr-tools';
import { getMessageRelays } from '../store/messages';
import { isRelayCheck, listenForWraps, type SignInKey } from './socket';

const TRY_AGAIN_MS = 20_000;

const samePlace = (url: string) => url.replace(/\/+$/, '').toLowerCase();

// Listens to one relay until it is stopped, also after the connection breaks
function keepListening(url: string, pubkey: string, key: SignInKey, onEvent: (wrap: NostrEvent) => void): () => void {
  let stop = () => {};
  let timer: ReturnType<typeof setTimeout> | undefined;
  let over = false;
  const start = () => {
    stop = listenForWraps(url, pubkey, key, undefined, {
      onEvent,
      onGone: () => { if (!over) timer = setTimeout(start, TRY_AGAIN_MS); },
    });
  };
  start();
  return () => {
    over = true;
    clearTimeout(timer);
    stop();
  };
}

interface Found {
  onWrap: (event: NostrEvent) => void; // the new kind (NIP-17)
  onOld: (event: NostrEvent) => void;  // the old kind (NIP-04), received and sent
}

// Everything encrypted that relays have for this account, from now on. Returns a function that ends it.
export function followMessages(ndk: NDK, pubkey: string, key: SignInKey, { onWrap, onOld }: Found): () => void {
  const raw = (event: NDKEvent) => event.rawEvent() as NostrEvent;
  const sub17 = ndk.subscribe({ kinds: [1059 as number], '#p': [pubkey] }, { closeOnEose: false });
  sub17.on('event', (event: NDKEvent) => { if (!isRelayCheck(event)) onWrap(raw(event)); });
  const sub04In = ndk.subscribe({ kinds: [4 as number], '#p': [pubkey] }, { closeOnEose: false });
  sub04In.on('event', (event: NDKEvent) => onOld(raw(event)));
  const sub04Out = ndk.subscribe({ kinds: [4 as number], authors: [pubkey] }, { closeOnEose: false });
  sub04Out.on('event', (event: NDKEvent) => onOld(raw(event)));

  // The user may receive messages on relays that are not in the settings, chosen in another app. A shared connection
  // that does not sign in is not enough either: with a signer app none does, otherwise only those of the settings.
  let listening = new Map<string, () => void>();
  let stopped = false;
  async function followMessageRelays() {
    const shared = new Set([...ndk.pool.relays.values()].filter(relay => relay.authPolicy).map(relay => samePlace(relay.url)));
    const extra = (await getMessageRelays(pubkey)).filter(url => !shared.has(samePlace(url)));
    if (stopped) return;
    const next = new Map(extra.map(url => [url, listening.get(url) ?? keepListening(url, pubkey, key, onWrap)]));
    for (const [url, stop] of listening) if (!next.has(url)) stop();
    listening = next;
  }
  void followMessageRelays();
  const onStored = (changes: Record<string, unknown>, area: string) => {
    if (area === 'local' && `dmRelays:${pubkey}` in changes) void followMessageRelays();
  };
  chrome.storage.onChanged.addListener(onStored);

  return () => {
    stopped = true;
    sub17.stop(); sub04In.stop(); sub04Out.stop();
    for (const stop of listening.values()) stop();
    chrome.storage.onChanged.removeListener(onStored);
  };
}
