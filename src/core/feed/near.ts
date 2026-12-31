import type NDK from '@nostr-dev-kit/ndk';
import { NDKRelaySet, type NDKUserProfile } from '@nostr-dev-kit/ndk';
import { knownProfile, takeProfile } from './profiles';

// Only the relays of the user. A stranger who writes to the user or likes a post names relays too, and to ask there
// would tell them when the user is here, and from which address.
export const ownRelays = (ndk: NDK): NDKRelaySet => NDKRelaySet.fromRelayUrls(ndk.explicitRelayUrls, ndk);

export async function nearProfile(ndk: NDK, pubkey: string): Promise<NDKUserProfile | null> {
  const known = knownProfile(pubkey);
  if (known) return known;
  const event = await ndk.fetchEvent({ kinds: [0], authors: [pubkey] }, { closeOnEose: true, relaySet: ownRelays(ndk) }).catch(() => null);
  if (event) takeProfile(event);
  return knownProfile(pubkey);
}
