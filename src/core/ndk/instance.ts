import NDK, { NDKPrivateKeySigner, NDKRelayAuthPolicies, type NDKSigner } from '@nostr-dev-kit/ndk';
import { safeRelay } from '../relays/safe';
import { checkAll } from './checked';
import { DEFAULT_RELAYS } from './config';
import { keepListening } from './reconnect';

const plain = (url: string) => url.replace(/\/+$/, '').toLowerCase();

// Signing in tells a relay who the user is (NIP-42), so only the relays that the user chose get it. NDK also opens those
// that other people name. A signer app would ask the user about each relay, so with one Nostru signs in nowhere here.
function signInAt(ndk: NDK, urls: string[]): void {
  if (!(ndk.signer instanceof NDKPrivateKeySigner)) return;
  const own = new Set(urls.map(plain));
  for (const relay of ndk.pool.relays.values()) {
    if (own.has(plain(relay.url))) relay.authPolicy = NDKRelayAuthPolicies.signIn({ ndk });
  }
}

const chosen = new WeakMap<NDK, Set<string>>(); // by the user

export function createNDK(key: string | NDKSigner, relayUrls: string[] = [...DEFAULT_RELAYS]): NDK {
  const own = new Set(relayUrls.map(plain));
  const ndk = new NDK({
    explicitRelayUrls: relayUrls,
    signer: typeof key === 'string' ? new NDKPrivateKeySigner(key) : key,
    enableOutboxModel: true,
    // Every signature is checked, for as long as a relay is open. By itself NDK checks fewer of them after a while.
    initialValidationRatio: 1,
    lowestValidationRatio: 1,
    validationRatioFn: () => 1,
    netDebug: keepListening,
    // Lists of other people name relays too. Those may not lead into the user's own computer or network.
    relayConnectionFilter: url => own.has(plain(url)) || safeRelay(url) !== null,
  });
  chosen.set(ndk, own);
  checkAll(ndk);
  signInAt(ndk, relayUrls);
  return ndk;
}

// Only the relay of the wallet: nobody else has to learn which keys the link has
export function createWalletNDK(secretHex: string, relayUrl: string): NDK {
  return checkAll(new NDK({
    explicitRelayUrls: [relayUrl],
    signer: new NDKPrivateKeySigner(secretHex),
    enableOutboxModel: false,
    autoConnectUserRelays: false,
    initialValidationRatio: 1,
    lowestValidationRatio: 1,
    validationRatioFn: () => 1,
    netDebug: keepListening,
  }));
}

// A relay that the user chose while Nostru is open. Also for one that is already there, or NDK would drop it soon if it
// had come from a post.
export function addOwnRelay(ndk: NDK, url: string): void {
  chosen.get(ndk)?.add(plain(url));
  ndk.addExplicitRelay(url, undefined, true);
  signInAt(ndk, [url]);
}

interface Held { users: number; ours: boolean }
const held = new WeakMap<NDK, Map<string, Held>>();

// NDK leaves a relay that is not the user's own after 30 seconds, also while somebody still listens there. This keeps
// it open until the returned function is called, once by each who asked for it.
export function holdRelays(ndk: NDK, urls: string[]): () => void {
  const all = held.get(ndk) ?? new Map<string, Held>();
  held.set(ndk, all);
  const { pool } = ndk;
  const { temporaryRelayTimers: timers } = pool as unknown as { temporaryRelayTimers?: Map<string, ReturnType<typeof setTimeout>> };
  const mine: string[] = [];
  for (const url of urls) {
    const there = [...pool.relays.values()].find(relay => plain(relay.url) === plain(url));
    const timer = there && timers?.get(there.url);
    if (there && timer) {
      clearTimeout(timer);
      timers?.delete(there.url);
    }
    const relay = there ?? pool.getRelay(url, true, false);
    const known = all.get(relay.url);
    all.set(relay.url, { users: (known?.users ?? 0) + 1, ours: known?.ours ?? (!there || !!timer) });
    mine.push(relay.url);
  }
  let over = false;
  return () => {
    if (over) return;
    over = true;
    for (const url of mine) {
      const now = all.get(url);
      if (!now) continue;
      if (now.users > 1) { all.set(url, { ...now, users: now.users - 1 }); continue; }
      all.delete(url);
      if (now.ours && !ndk.explicitRelayUrls.some(own => plain(own) === plain(url))) pool.removeRelay(url);
    }
  };
}
