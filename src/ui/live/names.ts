import { useEffect, useState } from 'react';
import type NDK from '@nostr-dev-kit/ndk';
import type { NDKUserProfile } from '@nostr-dev-kit/ndk';
import { encodePubkey, truncateNpub } from '../../core/keys';
import { nearProfile } from '../../core/feed/near';
import { useNDK } from '../../core/ndk';

// A chat has many lines by the same few people: each profile is asked for once
const asked = new WeakMap<NDK, Map<string, Promise<NDKUserProfile | null>>>();

function profileOf(ndk: NDK, pubkey: string): Promise<NDKUserProfile | null> {
  if (!asked.has(ndk)) asked.set(ndk, new Map());
  const profiles = asked.get(ndk)!;
  if (!profiles.has(pubkey)) {
    profiles.set(pubkey, nearProfile(ndk, pubkey).then(found => {
      if (!found) profiles.delete(pubkey); // perhaps the next time
      return found;
    }));
  }
  return profiles.get(pubkey)!;
}

// null: somebody who hides who they are
export function useName(pubkey: string | null): string {
  const { ndk } = useNDK();
  const [found, setFound] = useState<{ pubkey: string; name: string } | null>(null);
  useEffect(() => {
    if (!ndk || !pubkey) return;
    let gone = false;
    void profileOf(ndk, pubkey).then(profile => {
      const name = profile?.displayName || profile?.name;
      if (!gone && name) setFound({ pubkey, name });
    });
    return () => { gone = true; };
  }, [ndk, pubkey]);
  if (!pubkey) return 'Someone';
  return found?.pubkey === pubkey ? found.name : truncateNpub(encodePubkey(pubkey));
}

// The names of many people at once, by key: those that are known so far
export function useNames(pubkeys: string[]): Map<string, string> {
  const { ndk } = useNDK();
  const [names, setNames] = useState(new Map<string, string>());
  const key = [...new Set(pubkeys)].sort().join(',');
  useEffect(() => {
    if (!ndk || !key) return;
    let gone = false;
    for (const pubkey of key.split(',')) {
      void profileOf(ndk, pubkey).then(profile => {
        const name = [profile?.displayName, profile?.name].filter(Boolean).join(' ');
        if (!gone && name) setNames(before => (before.get(pubkey) === name ? before : new Map(before).set(pubkey, name)));
      });
    }
    return () => { gone = true; };
  }, [ndk, key]);
  return names;
}
