import { useEffect, useState } from 'react';
import { badgeRelays } from '../../core/badges/store';
import { fromStore, isNewer, knownRelease, lookForRelease, putOffVersion, RELEASE_KEY, RELEASE_LATER_KEY, type Release } from '../../core/update/release';
import { useConfiguredRelays } from '../feed/hooks';

const FRESH_MS = 60 * 60 * 1000;
const AGAIN_MS = 3 * FRESH_MS;

const running = () => chrome.runtime.getManifest().version;

// The last version that the maker told about. `sure`: the relays were asked, so no answer means that there is none.
export function useRelease(): { release: Release | null; later: string; sure: boolean } {
  const relays = useConfiguredRelays();
  const [state, setState] = useState<{ release: Release | null; later: string }>({ release: null, later: '' });
  const [sure, setSure] = useState(false);
  useEffect(() => {
    let gone = false;
    const read = async () => {
      const [release, later] = [await knownRelease(), await putOffVersion()];
      if (!gone) setState({ release, later });
    };
    void read();
    const changed = (changes: Record<string, chrome.storage.StorageChange>) => { if (RELEASE_KEY in changes || RELEASE_LATER_KEY in changes) void read(); };
    chrome.storage.local.onChanged.addListener(changed);
    return () => { gone = true; chrome.storage.local.onChanged.removeListener(changed); };
  }, []);
  useEffect(() => {
    if (!relays || fromStore()) return;
    let gone = false;
    const look = () => void lookForRelease(badgeRelays(relays), FRESH_MS).then(answered => { if (!gone && answered) setSure(true); }).catch(() => { /* the next time */ });
    look();
    const timer = setInterval(look, AGAIN_MS);
    return () => { gone = true; clearInterval(timer); };
  }, [relays]);
  return { ...state, sure };
}

export const isAhead = (release: Release | null) => !!release && !fromStore() && isNewer(release.version, running());
export const isUntold = (release: Release | null) => !fromStore() && (!release || isNewer(running(), release.version));
