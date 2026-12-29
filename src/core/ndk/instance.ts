import NDK, { NDKPrivateKeySigner, NDKRelayAuthPolicies, type NDKSigner } from '@nostr-dev-kit/ndk';
import { DEFAULT_RELAYS } from './config';

export function createNDK(key: string | NDKSigner, relayUrls: string[] = [...DEFAULT_RELAYS]): NDK {
  const local = typeof key === 'string';
  const signer = local ? new NDKPrivateKeySigner(key) : key;
  const ndk = new NDK({
    explicitRelayUrls: relayUrls,
    signer,
    enableOutboxModel: true,
  });
  // Signing in to a relay needs a signature. A signer app would ask the user about each relay, so it is left out there.
  if (local) ndk.relayAuthDefaultPolicy = NDKRelayAuthPolicies.signIn({ ndk });
  return ndk;
}
