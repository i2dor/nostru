import { useEffect, useState } from 'react';
import type NDK from '@nostr-dev-kit/ndk';
import type { NDKUserProfile } from '@nostr-dev-kit/ndk';
import { encodePubkey, truncateNpub } from '../../core/keys';
import { useNDK } from '../../core/ndk';

// A chat has many lines by the same few people: each profile is asked for once
const asked = new WeakMap<NDK, Map<string, Promise<NDKUserProfile | null>>>();

function profileOf(ndk: NDK, pubkey: string): Promise<NDKUserProfile | null> {
  if (!asked.has(ndk)) asked.set(ndk, new Map());
  const profiles = asked.get(ndk)!;
  if (!profiles.has(pubkey)) {
    profiles.set(pubkey, ndk.getUser({ pubkey }).fetchProfile().catch(() => null).then(found => {
      if (!found) profiles.delete(pubkey); // perhaps the next time
      return found;
    }));
  }
  return profiles.get(pubkey)!;
}

export function useName(pubkey: string): string {
  const { ndk } = useNDK();
  const [found, setFound] = useState<{ pubkey: string; name: string } | null>(null);
  useEffect(() => {
    if (!ndk) return;
    let gone = false;
    void profileOf(ndk, pubkey).then(profile => {
      const name = profile?.displayName || profile?.name;
      if (!gone && name) setFound({ pubkey, name });
    });
    return () => { gone = true; };
  }, [ndk, pubkey]);
  return found?.pubkey === pubkey ? found.name : truncateNpub(encodePubkey(pubkey));
}
