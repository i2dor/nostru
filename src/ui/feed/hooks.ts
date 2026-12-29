import { NDKSubscriptionCacheUsage, type NDKEvent, type NDKFilter, type NDKUserProfile } from '@nostr-dev-kit/ndk';
import { useEffect, useMemo, useState } from 'react';
import { COMMENT_KIND } from '../../core/events/nip22';
import { useNDK } from '../../core/ndk';
import { verifyNip05 } from '../../core/events/nip05';
import { fetchLatestEvent, onPublished } from '../../core/events/fetch';
import { addressOf, isDeletedBy } from '../../core/events/deletion';
import { collect, type CollectUpdate } from '../../core/events/collect';
import {
  cleanPubkeys, collectFollowLists, computeWot, isWotDefinitive,
  thirdCircleSources,
} from '../../core/feed/wot';
import { loadPopular } from '../../core/feed/popular';
import { getWotCache, saveWotCache, isWotStale, hashFollows, WOT_VERSION } from '../../core/store/wot';
import { getBlocks } from '../../core/store/blocks';
import { getMutes } from '../../core/store/mutes';
import { getPins } from '../../core/store/pins';
import { getBookmarks } from '../../core/store/bookmarks';
import { getDeletedNotes } from '../../core/store/deletedNotes';
import { getSavedRelays, relaysKey } from '../../core/store/relays';
import { useAccount } from '../context/AccountContext';

export function useFeed(
  filter: NDKFilter,
  enabled: boolean,
  opts?: { cacheUsage?: NDKSubscriptionCacheUsage },
): { events: NDKEvent[]; eose: boolean } {
  const { ndk } = useNDK();
  const [map, setMap] = useState<Map<string, NDKEvent>>(new Map());
  const [eose, setEose] = useState(false);

  const filterKey = JSON.stringify(filter);

  useEffect(() => {
    if (!ndk || !enabled) return;
    setMap(new Map());
    setEose(false);

    const sub = ndk.subscribe(filter, {
      closeOnEose: false,
      cacheUsage: opts?.cacheUsage,
    });

    sub.on('event', (ev: NDKEvent) => {
      setMap(prev => {
        const next = new Map(prev);
        next.set(ev.id, ev);
        return next;
      });
    });

    sub.on('eose', () => setEose(true));

    return () => sub.stop();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ndk, enabled, filterKey]);

  const events = Array.from(map.values()).sort((a, b) => (b.created_at ?? 0) - (a.created_at ?? 0));
  return { events, eose };
}

const MAX_ANSWERS = 300;
const MAX_ROUNDS = 10;

// The answers to a post, the answers to those, and so on. Many apps name only the post that is answered, so each round
// asks for the answers to what the one before it found.
export function useAnswers(id: string): { events: NDKEvent[]; eose: boolean } {
  const { ndk } = useNDK();
  const [state, setState] = useState<{ id: string; events: NDKEvent[]; eose: boolean }>({ id, events: [], eose: false });

  useEffect(() => {
    if (!ndk || !id) return;
    const found = new Map<string, NDKEvent>();
    const subs: { stop: () => void }[] = [];
    let waiting: string[] = [];
    let eose = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const show = () => setState({ id, events: Array.from(found.values()), eose });
    const ask = (ids: string[]) => {
      const sub = ndk.subscribe({ kinds: [1, COMMENT_KIND] as number[], '#e': ids, limit: 200 }, { closeOnEose: false });
      sub.on('event', (event: NDKEvent) => {
        if (event.id === id || found.has(event.id) || found.size >= MAX_ANSWERS) return;
        found.set(event.id, event);
        waiting.push(event.id);
        timer ??= setTimeout(next, 200);
      });
      sub.on('eose', () => { if (!eose) { eose = true; show(); } });
      subs.push(sub);
    };
    const next = () => {
      timer = undefined;
      show();
      const ids = waiting;
      waiting = [];
      if (ids.length > 0 && subs.length < MAX_ROUNDS) ask(ids);
    };
    setState({ id, events: [], eose: false });
    ask([id]);
    return () => {
      clearTimeout(timer);
      for (const sub of subs) sub.stop();
    };
  }, [ndk, id]);

  return state.id === id ? state : { events: [], eose: false };
}

export interface UseFollowsResult {
  list: string[] | null;
  uncertain: boolean;
  retry: () => void;
}

export function useFollows(pubkey: string | null): UseFollowsResult {
  const { ndk } = useNDK();
  const [list, setList] = useState<string[] | null>(null);
  const [uncertain, setUncertain] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!ndk || !pubkey) return;
    let cancelled = false;
    setList(null);
    setUncertain(false);

    fetchLatestEvent(ndk, { kinds: [3], authors: [pubkey] }).then(result => {
      if (cancelled) return;
      if (result.status === 'uncertain') {
        setUncertain(true);
        return;
      }
      if (result.status === 'not_found') {
        setList([]);
        return;
      }
      const pubkeys = result.event.tags.filter(t => t[0] === 'p' && t[1]).map(t => t[1]);
      setList(cleanPubkeys(pubkeys));
    }).catch(() => {
      if (!cancelled) setUncertain(true);
    });

    return () => { cancelled = true; };
  // attempt increments on retry
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ndk, pubkey, attempt]);

  useEffect(() => {
    if (!pubkey) return;
    return onPublished((pk, kind, event) => {
      if (pk !== pubkey || kind !== 3) return;
      setList(cleanPubkeys(event.tags.filter(t => t[0] === 'p').map(t => t[1])));
      setUncertain(false);
    });
  }, [pubkey]);

  const retry = () => setAttempt(a => a + 1);

  return { list, uncertain, retry };
}

export function useProfile(pubkey: string): NDKUserProfile | null {
  const { ndk } = useNDK();
  const [profile, setProfile] = useState<NDKUserProfile | null>(null);

  useEffect(() => {
    if (!ndk) return;
    let cancelled = false;
    const user = ndk.getUser({ pubkey });
    user.fetchProfile().then(p => {
      if (!cancelled) setProfile(p ?? null);
    });
    return () => { cancelled = true; };
  }, [ndk, pubkey]);

  return profile;
}

// null until this exact request (filters + relays + retry) has an answer
export function useCollect(filters: NDKFilter[] | null, relayUrls: string[] | null, timeoutMs: number, retryKey = 0): CollectUpdate | null {
  const { ndk } = useNDK();
  const key = JSON.stringify([filters, relayUrls, timeoutMs, retryKey]);
  const [state, setState] = useState<{ key: string; update: CollectUpdate } | null>(null);
  useEffect(() => {
    if (!ndk || !filters || !relayUrls?.length) return;
    return collect(ndk, filters, relayUrls, timeoutMs, update => setState({ key, update }));
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ndk, key]);
  return state && state.key === key ? state.update : null;
}

export function useConfiguredRelays(): string[] | null {
  const { session } = useAccount();
  const pubkey = session.status === 'unlocked' ? session.account.pubkey : null;
  const [urls, setUrls] = useState<string[] | null>(null);
  useEffect(() => {
    let gone = false;
    const load = () => { void getSavedRelays(pubkey).then(r => { if (!gone) setUrls(r.map(x => x.url)); }); };
    load();
    const listener = (c: Record<string, chrome.storage.StorageChange>) => { if (relaysKey(pubkey) in c) load(); };
    chrome.storage.local.onChanged.addListener(listener);
    return () => { gone = true; chrome.storage.local.onChanged.removeListener(listener); };
  }, [pubkey]);
  return urls;
}

// The feed stays mounted under Settings, so a switch must reach it through storage
export function useStoredFlag(storageKey: string, load: () => Promise<boolean>): boolean {
  const [on, setOn] = useState(true);
  useEffect(() => {
    void load().then(setOn);
    const listener = (c: Record<string, chrome.storage.StorageChange>) => { if (storageKey in c) void load().then(setOn); };
    chrome.storage.local.onChanged.addListener(listener);
    return () => chrome.storage.local.onChanged.removeListener(listener);
  }, [storageKey, load]);
  return on;
}

export function useWot(pubkey: string, follows: string[] | null, enabled: boolean): { entries: string[]; building: boolean } {
  const { ndk } = useNDK();
  const relayUrls = useConfiguredRelays();
  const key = JSON.stringify([pubkey, follows, enabled, relayUrls]);
  const [state, setState] = useState<{ key: string; entries: string[]; building: boolean } | null>(null);
  useEffect(() => {
    if (!ndk || !enabled || !follows?.length || !relayUrls?.length) return;
    let cancelled = false;
    let stop: (() => void) | undefined;
    const none = new Set<string>(); // mute and block are applied when the feed is shown
    const askLists = (owners: string[], relays: string[]) => new Promise<Map<string, string[]>>(resolve => {
      const filters: NDKFilter[] = [];
      for (let i = 0; i < owners.length; i += 250) filters.push({ kinds: [3], authors: owners.slice(i, i + 250) });
      if (filters.length === 0) { resolve(new Map()); return; }
      stop = collect(ndk, filters, relays, 8000, u => { if (u.done) resolve(collectFollowLists(u.events)); });
    });
    void (async () => {
      const cached = await getWotCache(pubkey);
      if (cancelled) return;
      if (cached && !isWotStale(cached, follows)) { setState({ key, entries: cached.entries, building: false }); return; }
      // until their lists arrive: the people I follow, never everything
      setState({ key, entries: computeWot(pubkey, follows, new Map(), none, none), building: true });
      const asked = cleanPubkeys(follows).slice(0, 500);
      const lists = await askLists(asked, relayUrls);
      if (cancelled) return;
      let entries = computeWot(pubkey, follows, lists, none, none);
      let complete = isWotDefinitive(lists.size, asked.length);
      const sources = thirdCircleSources(pubkey, follows, entries);
      if (sources.length > 0) {
        const further = await askLists(sources, relayUrls.slice(0, 3)); // these lists are large, three relays are enough
        if (cancelled) return;
        entries = computeWot(pubkey, follows, lists, none, none, further);
        complete = complete && isWotDefinitive(further.size, sources.length);
      }
      setState({ key, entries, building: false });
      if (complete) {
        void saveWotCache(pubkey, { version: WOT_VERSION, entries, timestamp: Date.now(), followsHash: hashFollows(follows) });
      }
    })();
    return () => { cancelled = true; stop?.(); };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ndk, key]);
  return state && state.key === key ? state : { entries: [], building: true };
}

// Popular accounts, for someone who follows nobody yet. null while they load.
export function usePopular(enabled: boolean): string[] | null {
  const { ndk } = useNDK();
  const relayUrls = useConfiguredRelays();
  const [popular, setPopular] = useState<string[] | null>(null);
  useEffect(() => {
    if (!ndk || !enabled || !relayUrls?.length) return;
    let cancelled = false;
    void loadPopular(ndk, relayUrls).then(list => { if (!cancelled) setPopular(list); });
    return () => { cancelled = true; };
  }, [ndk, enabled, relayUrls]);
  return popular;
}

export function useNip05(identifier: string | undefined, pubkey: string): boolean | null {
  const [verified, setVerified] = useState<boolean | null>(null);

  useEffect(() => {
    if (!identifier) { setVerified(false); return; }
    let cancelled = false;
    verifyNip05(identifier, pubkey).then(result => {
      if (!cancelled) setVerified(result);
    });
    return () => { cancelled = true; };
  }, [identifier, pubkey]);

  return verified;
}

export function useNoteStats(note: NDKEvent): { likes: number; reposts: number; zaps: number; deleted: boolean } {
  const { events } = useFeed(
    { kinds: [5, 6, 7, 16, 9735] as number[], '#e': [note.id] },
    !!note.id,
  );
  return useMemo(() => ({
    likes: events.filter(e => e.kind === 7).length,
    reposts: events.filter(e => e.kind === 6 || e.kind === 16).length,
    zaps: events.filter(e => e.kind === 9735).length,
    deleted: isDeletedBy(note, events),
  }), [events, note]);
}

// For posts shown without their likes: quotes and articles
export function useDeleted(post: NDKEvent | null): boolean {
  const address = post && addressOf(post);
  const { events } = useFeed(
    { kinds: [5], authors: [post?.pubkey ?? ''], ...(address ? { '#a': [address] } : { '#e': [post?.id ?? ''] }) },
    !!post,
  );
  const mine = useDeletedNotes();
  return !!post && (mine.has(post.id) || isDeletedBy(post, events));
}

function useStorageSet(storageKey: string, loader: (pk: string) => Promise<string[]>, pubkey: string | null): Set<string> {
  const [set, setSet] = useState<Set<string>>(new Set());
  useEffect(() => {
    setSet(new Set()); // clear on key change (account switch)
    if (!pubkey) return;
    let cancelled = false;
    loader(pubkey)
      .then(list => { if (!cancelled) setSet(new Set(list)); })
      .catch(() => { if (!cancelled) setSet(new Set()); });
    const listener = (changes: Record<string, chrome.storage.StorageChange>) => {
      if (storageKey in changes) {
        setSet(new Set((changes[storageKey].newValue as string[] | undefined) ?? []));
      }
    };
    chrome.storage.local.onChanged.addListener(listener);
    return () => {
      cancelled = true;
      chrome.storage.local.onChanged.removeListener(listener);
    };
  // storageKey includes pubkey so this re-runs on account switch
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [storageKey, pubkey]);
  return set;
}

function useActivePubkey(): string | null {
  const { session } = useAccount();
  if (session.status === 'locked' || session.status === 'unlocked') return session.account.pubkey;
  return null;
}

export function useBlocks(): Set<string> {
  const pk = useActivePubkey();
  return useStorageSet(pk ? `blocks:${pk}` : '', getBlocks, pk);
}
export function useMutes(): Set<string> {
  const pk = useActivePubkey();
  return useStorageSet(pk ? `mutes:${pk}` : '', getMutes, pk);
}
export function usePins(): Set<string> {
  const pk = useActivePubkey();
  return useStorageSet(pk ? `pins:${pk}` : '', getPins, pk);
}
export function useDeletedNotes(): Set<string> {
  const pk = useActivePubkey();
  return useStorageSet(pk ? `deletedNotes:${pk}` : '', getDeletedNotes, pk);
}
export function useBookmarks(): Set<string> {
  const pk = useActivePubkey();
  return useStorageSet(pk ? `bookmarks:${pk}` : '', getBookmarks, pk);
}


