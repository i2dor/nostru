import { NDKSubscriptionCacheUsage, type NDKEvent, type NDKFilter, type NDKUserProfile } from '@nostr-dev-kit/ndk';
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { COMMENT_KIND } from '../../core/events/nip22';
import { useNDK } from '../../core/ndk';
import { verifyNip05 } from '../../core/events/nip05';
import { fetchLatestEvent, onPublished } from '../../core/events/fetch';
import { addressOf, isDeletedBy } from '../../core/events/deletion';
import { collect, type CollectUpdate } from '../../core/events/collect';
import { readOwnList } from '../../core/events/lists';
import { answeredIds } from '../../core/events/tree';
import {
  cleanPubkeys, collectFollowLists, computeWot, isWotDefinitive,
  thirdCircleSources,
} from '../../core/feed/wot';
import { loadPopular } from '../../core/feed/popular';
import { knownProfile, takeProfile, watchProfile } from '../../core/feed/profiles';
import { ownRelays } from '../../core/feed/near';
import { History } from '../../core/events/history';
import { newestVersions } from '../../core/feed/explore';
import { relaysOf } from '../../core/relays/zap';
import { otherRelays, plain, writesOf } from '../../core/relays/others';
import { getWotCache, saveWotCache, isWotStale, hashFollows, WOT_VERSION } from '../../core/store/wot';
import { getBlocks } from '../../core/store/blocks';
import { getMutes } from '../../core/store/mutes';
import { getPins } from '../../core/store/pins';
import { getBookmarks } from '../../core/store/bookmarks';
import { getDeletedNotes } from '../../core/store/deletedNotes';
import { getSavedRelays, relaysKey } from '../../core/store/relays';
import { getSeenList, ownListKey, type OwnList, type SeenList } from '../../core/store/ownLists';
import { getUnread, unreadKey, type Unread } from '../../core/store/unread';
import { useAccount } from '../context/AccountContext';

const SHOW_AFTER_MS = 50;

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
    const found = new Map<string, NDKEvent>();
    let timer: ReturnType<typeof setTimeout> | undefined;
    const show = () => {
      clearTimeout(timer);
      timer = undefined;
      setMap(new Map(found));
    };

    const sub = ndk.subscribe(filter, {
      closeOnEose: false,
      cacheUsage: opts?.cacheUsage,
    });

    // Drawn together: a popular post gets thousands of likes at once
    sub.on('event', (ev: NDKEvent) => {
      found.set(ev.id, ev);
      timer ??= setTimeout(show, SHOW_AFTER_MS);
    });

    sub.on('eose', () => { show(); setEose(true); });

    return () => { clearTimeout(timer); sub.stop(); };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ndk, enabled, filterKey]);

  const events = useMemo(() => Array.from(map.values()).sort((a, b) => (b.created_at ?? 0) - (a.created_at ?? 0)), [map]);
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
        if (answeredIds(event).length === 0) return; // it quotes the post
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

const PROFILE_WAIT_MS = 3000;

// The first version that a relay sends is shown at once, and a newer one takes its place. With `sure`, on the profile
// itself, relays that say nothing are asked again directly. With `near`, only the user's own relays are asked.
export function useProfile(pubkey: string, sure = false, near = false): NDKUserProfile | null {
  const { ndk } = useNDK();
  const watch = useCallback((tell: () => void) => watchProfile(pubkey, tell), [pubkey]);
  const profile = useSyncExternalStore(watch, () => knownProfile(pubkey));

  useEffect(() => {
    if (!ndk || !pubkey) return;
    const sub = ndk.subscribe({ kinds: [0], authors: [pubkey] }, {
      closeOnEose: true, groupable: true, groupableDelay: 25, cacheUsage: NDKSubscriptionCacheUsage.ONLY_RELAY,
      ...(near ? { relaySet: ownRelays(ndk) } : {}),
    });
    sub.on('event', (event: NDKEvent) => { takeProfile(event); });
    const timer = sure ? setTimeout(() => {
      if (knownProfile(pubkey)) return;
      void fetchLatestEvent(ndk, { kinds: [0], authors: [pubkey] }).then(result => {
        if (result.status === 'found') takeProfile(result.event);
      }).catch(() => { /* the short key stands in for the name */ });
    }, PROFILE_WAIT_MS) : undefined;
    return () => { clearTimeout(timer); sub.stop(); };
  }, [ndk, pubkey, sure, near]);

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

const PAGE = 100;
const PAGE_WAIT_MS = 5000;
const AUTHORS_AT_ONCE = 500; // many relays drop a longer request
const NO_POSTS: NDKEvent[] = [];
const NOTHING_YET = { events: NO_POSTS, since: 0, busy: true, over: false };

interface AllPosts {
  events: NDKEvent[];
  busy: boolean;
  over: boolean; // no relay has anything older
  older: () => void;
}

// All that these accounts posted: what comes in now, and page by page what is older, as far back as the relays go.
// Asks the user's own relays, and others for people who do not write there.
export function useAllPosts(authors: string[] | null, kinds: number[]): AllPosts {
  const { ndk } = useNDK();
  const relays = useConfiguredRelays();
  const [state, setState] = useState(NOTHING_YET);
  const load = useRef(() => {});
  const on = !!authors?.length;
  const live = useFeed({ kinds, authors: authors ?? [], limit: 50 }, on);
  const key = JSON.stringify([authors, kinds, relays]);

  useEffect(() => {
    if (!ndk || !relays || !authors?.length) return;
    const stops = new Set<() => void>();
    const places = new Map<string, { url: string; authors: string[] }>();
    let gone = false;
    let busy = false;
    let again = false;
    let known = false; // where else to look
    const history = new History<NDKEvent>((place, until) => new Promise(resolve => {
      const { url, authors: who } = places.get(place)!;
      const filter = { kinds, authors: who, limit: PAGE, ...(until === undefined ? {} : { until }) };
      stops.add(collect(ndk, [filter], [url], PAGE_WAIT_MS, page => {
        if (page.done) resolve({ events: page.events, answered: page.answered > 0 });
      }));
    }));
    const add = (url: string, who: string[]) => {
      for (let i = 0; i < who.length; i += AUTHORS_AT_ONCE) {
        const place = `${plain(url)}#${i}`;
        if (!places.has(place)) places.set(place, { url, authors: who.slice(i, i + AUTHORS_AT_ONCE) });
      }
      history.add([...places.keys()]);
    };
    const show = () => {
      if (!gone) setState({ events: history.list(), since: history.since, busy: busy || (history.over && !known), over: known && history.over });
    };
    const older = async () => {
      if (gone || busy) { again = busy; return; }
      if (history.over) { show(); return; }
      busy = true;
      show();
      await history.older(show);
      busy = false;
      if (again) { again = false; void older(); } else show();
    };
    const lookElsewhere = (urls: Map<string, string[]>) => {
      if (gone) return;
      known = true;
      const before = places.size;
      for (const [url, who] of urls) add(url, who);
      if (places.size > before) void older();
      else show();
    };
    load.current = () => { if (!busy) void older(); };
    for (const url of relays) add(url, authors);
    const first = older();
    if (authors.length === 1) {
      void relaysOf(ndk, authors[0]).then(list => lookElsewhere(new Map(list.filter(r => r.write).map(r => [r.url, authors]))));
    } else {
      // By then NDK knows where most of them write
      void first.then(() => lookElsewhere(otherRelays(writesOf(ndk, authors), relays)));
    }
    return () => {
      gone = true;
      for (const stop of stops) stop();
      setState(NOTHING_YET);
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ndk, key]);

  const events = useMemo(() => {
    const all = new Map(state.events.map(ev => [ev.id, ev]));
    for (const ev of live.events) if ((ev.created_at ?? 0) >= state.since) all.set(ev.id, ev);
    const list = Array.from(all.values());
    const articles = new Set(newestVersions(list.filter(ev => ev.kind === 30023)));
    return list
      .filter(ev => ev.kind !== 30023 || articles.has(ev))
      .sort((a, b) => (b.created_at ?? 0) - (a.created_at ?? 0));
  }, [state, live.events]);

  return { events, busy: state.busy, over: state.over, older: useCallback(() => load.current(), []) };
}

const ALL_READ: Unread = { notes: [], messages: 0 };

export function useUnread(pubkey: string): Unread {
  const [unread, setUnread] = useState(ALL_READ);
  useEffect(() => {
    let gone = false;
    const load = () => { void getUnread(pubkey).then(u => { if (!gone) setUnread(u); }); };
    load();
    const listener = (c: Record<string, chrome.storage.StorageChange>) => { if (unreadKey(pubkey) in c) load(); };
    chrome.storage.local.onChanged.addListener(listener);
    return () => { gone = true; setUnread(ALL_READ); chrome.storage.local.onChanged.removeListener(listener); };
  }, [pubkey]);
  return unread;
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
const LISTS_AFTER_MS = 4000; // the feed comes first

// Mutes and bookmarks made in other apps
export function useOwnLists(pubkey: string): void {
  const { ndk } = useNDK();
  useEffect(() => {
    if (!ndk || !pubkey) return;
    const timer = setTimeout(() => {
      for (const list of ['mutes', 'bookmarks'] as const) void readOwnList(ndk, list).catch(() => { /* the next time Nostru opens */ });
    }, LISTS_AFTER_MS);
    return () => clearTimeout(timer);
  }, [ndk, pubkey]);
}

// The list as it was last seen on the relays. null: not seen yet.
export function useSeenList(pubkey: string, list: OwnList): SeenList | null {
  const [seen, setSeen] = useState<SeenList | null>(null);
  useEffect(() => {
    let gone = false;
    const load = () => { void getSeenList(pubkey, list).then(now => { if (!gone) setSeen(now); }); };
    load();
    const listener = (c: Record<string, chrome.storage.StorageChange>) => { if (ownListKey(pubkey, list) in c) load(); };
    chrome.storage.local.onChanged.addListener(listener);
    return () => { gone = true; chrome.storage.local.onChanged.removeListener(listener); };
  }, [pubkey, list]);
  return seen;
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
