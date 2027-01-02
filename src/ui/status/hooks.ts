import { useCallback, useEffect, useMemo, useReducer, useState, useSyncExternalStore } from 'react';
import type { NDKEvent, NDKKind } from '@nostr-dev-kit/ndk';
import { useNDK } from '../../core/ndk';
import { isOver, STATUS_KIND, STATUS_SORTS, type Status } from '../../core/events/status';
import { onPublished } from '../../core/events/fetch';
import { ownRelays } from '../../core/feed/near';
import { isNear, knownStatuses, setNear, takeStatus, watchStatuses } from '../../core/feed/statuses';
import { wordTest } from '../../core/feed/rules';
import { cleanPubkeys } from '../../core/feed/wot';
import { getLooks } from '../../core/store/theme';
import { getOwnNewest, ownNewestKey } from '../../core/store/ownNewest';
import { useAccount } from '../context/AccountContext';
import { useFeedRules } from '../feed/rules';

const MAX_PEOPLE = 1000; // in one question to a relay
const MAX_STATUSES = 500;
const RECENT_S = 7 * 24 * 3600; // one without an end is forgotten by its owner sooner or later
const LONGEST_TIMER = 2_000_000_000;
const ASKED = { kinds: [STATUS_KIND as NDKKind], '#d': [...STATUS_SORTS] };

// Whether statuses stand under the names in posts. Read once for all the posts on the screen.
let on = false;
const watchers = new Set<() => void>();
const load = () => { void getLooks().then(looks => { on = looks.statuses; for (const tell of watchers) tell(); }); };
const onLooks = (c: Record<string, chrome.storage.StorageChange>) => { if ('looks' in c) load(); };

function watchOn(tell: () => void): () => void {
  if (watchers.size === 0) {
    chrome.storage.local.onChanged.addListener(onLooks);
    load();
  }
  watchers.add(tell);
  return () => {
    watchers.delete(tell);
    if (watchers.size === 0) chrome.storage.local.onChanged.removeListener(onLooks);
  };
}

export const useStatusesOn = (): boolean => useSyncExternalStore(watchOn, () => on);

// Once, in the shell: one question to the user's own relays, about the people that they follow. What comes later comes by itself.
export function useStatusUpdates(): void {
  const { ndk } = useNDK();
  const { session } = useAccount();
  const me = session.status === 'unlocked' ? session.account.pubkey : '';
  const on = useStatusesOn();
  const [people, setPeople] = useState(''); // as text, so that the same list again asks nothing

  useEffect(() => {
    setPeople('');
    if (!me) return;
    let gone = false;
    const show = (tags: string[][]) => { if (!gone) setPeople([me, ...cleanPubkeys(tags.filter(t => t[0] === 'p' && t[1]).map(t => t[1])).slice(-MAX_PEOPLE)].join(' ')); };
    const load = () => { void getOwnNewest(me, 3).then(list => show(list?.tags ?? [])).catch(() => { /* then only what profiles show */ }); };
    const onStored = (c: Record<string, chrome.storage.StorageChange>) => { if (ownNewestKey(me) in c) load(); };
    load();
    chrome.storage.local.onChanged.addListener(onStored);
    const stop = onPublished((who, kind, event) => { if (who === me && kind === 3) show(event.tags); });
    return () => { gone = true; stop(); chrome.storage.local.onChanged.removeListener(onStored); };
  }, [me]);

  useEffect(() => {
    setNear(people ? people.split(' ') : []);
    if (!ndk || !on || !people) return;
    const since = Math.floor(Date.now() / 1000) - RECENT_S;
    const sub = ndk.subscribe({ ...ASKED, authors: people.split(' '), since, limit: MAX_STATUSES }, { closeOnEose: false, groupable: false, relaySet: ownRelays(ndk) });
    sub.on('event', (event: NDKEvent) => takeStatus(event));
    return () => sub.stop();
  }, [ndk, on, people]);
}

// What this person says now, without what is over. ask: on the profile itself, where the relays are asked about them
export function useStatuses(pubkey: string, ask = false): Status[] {
  const { ndk } = useNDK();
  const watch = useCallback((tell: () => void) => watchStatuses(pubkey, tell), [pubkey]);
  const all = useSyncExternalStore(watch, () => knownStatuses(pubkey));
  const [, again] = useReducer((n: number) => n + 1, 0);
  const shown = STATUS_SORTS.flatMap(sort => { const status = all?.[sort]; return status && !isOver(status) ? [status] : []; });
  const end = Math.min(...shown.map(status => status.until ?? Infinity));

  useEffect(() => {
    if (end === Infinity) return;
    const timer = setTimeout(again, Math.min(LONGEST_TIMER, Math.max(0, end * 1000 - Date.now()) + 500));
    return () => clearTimeout(timer);
  }, [end, all]);

  useEffect(() => {
    if (!ndk || !ask || pubkey.length !== 64) return;
    const sub = ndk.subscribe({ ...ASKED, authors: [pubkey] }, { closeOnEose: false, groupable: false });
    sub.on('event', (event: NDKEvent) => takeStatus(event));
    return () => sub.stop();
  }, [ndk, ask, pubkey]);

  return shown;
}

// Under a name in a post: the newest thing that somebody whom the user follows says, when no word in it is hidden
export function useStatusLine(pubkey: string): Status | null {
  const on = useStatusesOn();
  const { words } = useFeedRules();
  const hides = useMemo(() => wordTest(words), [words]);
  const [status] = useStatuses(pubkey);
  if (!on || !status || !isNear(pubkey) || (status.until === null && status.at < Date.now() / 1000 - RECENT_S)) return null;
  return hides({ pubkey, content: status.text, tags: [] }) ? null : status;
}
