import { useCallback, useEffect, useState } from 'react';
import { nearProfile } from '../../core/feed/near';
import { useNDK } from '../../core/ndk';
import { encodePubkey, truncateNpub } from '../../core/keys';

// What to call several people. Until a profile is there, the start of the npub.
export function useNames(people: string[]): (pubkey: string) => string {
  const { ndk } = useNDK();
  const [names, setNames] = useState(new Map<string, string>());
  const id = people.join();
  useEffect(() => {
    if (!ndk || !id) return;
    let gone = false;
    for (const pubkey of id.split(',')) {
      void nearProfile(ndk, pubkey).then(profile => {
        const name = profile?.displayName || profile?.name;
        if (name && !gone) setNames(before => new Map(before).set(pubkey, name));
      }).catch(() => { /* the npub stays */ });
    }
    return () => { gone = true; };
  }, [ndk, id]);
  return useCallback((pubkey: string) => names.get(pubkey) ?? truncateNpub(encodePubkey(pubkey)), [names]);
}
