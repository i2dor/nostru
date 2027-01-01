import { useCallback, useEffect, useMemo, useState } from 'react';
import { NDKEvent } from '@nostr-dev-kit/ndk';
import type { NostrEvent } from 'nostr-tools';
import { onAccess } from '../../core/access';
import { useNDK } from '../../core/ndk';
import { collect } from '../../core/events/collect';
import { pageAddress, pageKey, writtenForms } from '../../core/pages/address';
import { getPageCache, getPeople, pageCacheKey, pageFollowsKey } from '../../core/pages/cache';
import { COMMENT_KIND } from '../../core/events/nip22';
import { pageOf } from '../../core/pages/comments';
import { HIGHLIGHT_KIND } from '../../core/pages/highlights';
import { newsOnPages } from '../../core/pages/talked';
import { keepOnPages } from '../../core/pages/refresh';
import { getPageComments } from '../../core/store/settings';
import { notesAbout, notesOf, type Note } from '../../core/dm/notes';
import { talkOf } from '../../core/dm/talk';
import { useKeptNotes } from '../messages/hooks';
import { useBlocks, useConfiguredRelays, useFeed, useMutes, useStoredFlag } from '../feed/hooks';

export interface OpenPage { address: string; title: string; tabId?: number }

// The web page next to the side panel. null when there is none, such as Chrome's own pages.
export function useOpenPage(active: boolean): OpenPage | null {
  const [page, setPage] = useState<OpenPage | null>(null);
  useEffect(() => {
    if (!active) { setPage(null); return; }
    let gone = false;
    const look = () => {
      chrome.tabs.query({ active: true, currentWindow: true }).then(([tab]) => {
        const address = pageAddress(tab?.url);
        const title = tab?.title ?? '';
        const tabId = tab?.id;
        if (!gone) setPage(before => (before?.address === address && before?.title === title && before?.tabId === tabId ? before : address ? { address, title, tabId } : null));
      }).catch(() => { /* the window is closing */ });
    };
    const changed = (_id: number, change: { url?: string; title?: string; status?: string }) => {
      if (change.url || change.title || change.status === 'complete') look();
    };
    look();
    chrome.tabs.onActivated.addListener(look);
    chrome.tabs.onUpdated.addListener(changed);
    const stop = onAccess(look);
    return () => {
      gone = true;
      stop();
      chrome.tabs.onActivated.removeListener(look);
      chrome.tabs.onUpdated.removeListener(changed);
    };
  }, [active]);
  return page;
}

// null until it is read, so that nothing shows and goes away again
export function usePageCommentsOn(): boolean | null {
  const [ready, setReady] = useState(false);
  const on = useStoredFlag('settings', getPageComments);
  useEffect(() => { void getPageComments().then(() => setReady(true)); }, []);
  return ready ? on : null;
}

export interface PageComments {
  near: NDKEvent[]; // from the user and the network
  others: NDKEvent[];
  asking: boolean;
  askRelays: () => void;
  add: (event: NDKEvent) => void;
}

// What people said on web pages lately, as it is on this computer, and who belongs to the user's network
export function usePageCache(pubkey: string): { events: NostrEvent[]; network: Set<string> } {
  const [events, setEvents] = useState<NostrEvent[]>([]);
  const [network, setNetwork] = useState<Set<string>>(new Set());
  useEffect(() => {
    let gone = false;
    const load = () => {
      void Promise.all([getPageCache(pubkey), getPeople(pubkey)]).then(([cache, people]) => {
        if (gone) return;
        setEvents(cache?.events ?? []);
        setNetwork(new Set(people));
      });
    };
    load();
    const changed = (c: Record<string, chrome.storage.StorageChange>) => { if (pageCacheKey(pubkey) in c || pageFollowsKey(pubkey) in c) load(); };
    const rebuilt = (c: Record<string, chrome.storage.StorageChange>) => { if (`wot:${pubkey}` in c) load(); };
    chrome.storage.session.onChanged.addListener(changed);
    chrome.storage.local.onChanged.addListener(rebuilt);
    return () => {
      gone = true;
      chrome.storage.session.onChanged.removeListener(changed);
      chrome.storage.local.onChanged.removeListener(rebuilt);
    };
  }, [pubkey]);
  return { events, network };
}

// Answers to highlights name the highlight and not the page, so they are asked for on their own, once the user opens them
export function usePageComments(pubkey: string, address: string | null, withAnswers = false): PageComments {
  const { ndk } = useNDK();
  const relays = useConfiguredRelays();
  const blocks = useBlocks();
  const mutes = useMutes();
  const { events, network } = usePageCache(pubkey);
  const [asking, setAsking] = useState(false);
  const key = pageKey(address ?? undefined);

  // Only when the user presses the button: the relays then learn which page this is
  const askRelays = useCallback(() => {
    if (!ndk || !address || !relays?.length || asking) return;
    setAsking(true);
    collect(ndk, [
      { kinds: [1111 as number], '#I': writtenForms(address), limit: 200 },
      { kinds: [HIGHLIGHT_KIND as number], '#r': writtenForms(address), limit: 200 },
    ], relays, 8000, update => {
      if (!update.done) return;
      setAsking(false);
      void keepOnPages(pubkey, update.events.map(event => event.rawEvent() as NostrEvent));
    });
  }, [ndk, address, relays, asking, pubkey]);

  const add = useCallback((event: NDKEvent) => { void keepOnPages(pubkey, [event.rawEvent() as NostrEvent]); }, [pubkey]);

  const here = useMemo(() => (!key ? [] : events
    .filter(event => pageKey(pageOf(event) ?? undefined) === key)
    .map(event => new NDKEvent(ndk ?? undefined, event))), [events, key, ndk]);
  const marks = here.filter(event => event.kind === HIGHLIGHT_KIND).map(event => event.id).slice(0, 100);
  const { events: answers } = useFeed({ kinds: [COMMENT_KIND as number], '#E': marks, limit: 200 }, withAnswers && marks.length > 0);
  const answersKey = marks.length > 0 ? answers.map(event => event.id).join() : '';

  const [near, others] = useMemo(() => {
    const all = [...here, ...(answersKey ? answers : [])].filter(event => !blocks.has(event.pubkey) && !mutes.has(event.pubkey));
    return [all.filter(event => network.has(event.pubkey)), all.filter(event => !network.has(event.pubkey))];
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [here, answersKey, blocks, mutes, network]);

  return { near, others, asking, askRelays, add };
}

// The user's own notes with this page in them. Compared on this computer, so no relay learns which page is open.
export function useNotesAbout(me: string, address: string | null): Note[] {
  const kept = useKeptNotes();
  const all = useMemo(() => notesOf(talkOf(kept ?? [], me)), [kept, me]);
  return useMemo(() => (address ? notesAbout(all, address) : []), [all, address]);
}

// What others wrote on pages where the user wrote too. With the comments on web pages turned off there is nothing here.
export function usePageNews(pubkey: string): NDKEvent[] {
  const { ndk } = useNDK();
  const { events } = usePageCache(pubkey);
  const blocks = useBlocks();
  const mutes = useMutes();
  return useMemo(() => newsOnPages(events, pubkey, who => blocks.has(who) || mutes.has(who)).slice(0, 50).map(event => new NDKEvent(ndk ?? undefined, event)), [events, pubkey, blocks, mutes, ndk]);
}
