import { useCallback, useEffect, useMemo, useState } from 'react';
import { NDKEvent } from '@nostr-dev-kit/ndk';
import type { NostrEvent } from 'nostr-tools';
import { useNDK } from '../../core/ndk';
import { collect } from '../../core/events/collect';
import { pageAddress, pageKey, writtenForms } from '../../core/pages/address';
import { getPageCache, getPeople, pageCacheKey, pageFollowsKey, savePageCache } from '../../core/pages/cache';
import { isPageComment, pageOf } from '../../core/pages/comments';
import { recount } from '../../core/pages/refresh';
import { getPageComments } from '../../core/store/settings';
import { useBlocks, useConfiguredRelays, useMutes, useStoredFlag } from '../feed/hooks';

export interface OpenPage { address: string; title: string }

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
        if (!gone) setPage(before => (before?.address === address && before?.title === title ? before : address ? { address, title } : null));
      }).catch(() => { /* the window is closing */ });
    };
    const changed = (_id: number, change: { url?: string; title?: string; status?: string }) => {
      if (change.url || change.title || change.status === 'complete') look();
    };
    look();
    chrome.tabs.onActivated.addListener(look);
    chrome.tabs.onUpdated.addListener(changed);
    return () => {
      gone = true;
      chrome.tabs.onActivated.removeListener(look);
      chrome.tabs.onUpdated.removeListener(changed);
    };
  }, [active]);
  return page;
}

export function usePageCommentsOn(): boolean {
  const [ready, setReady] = useState(false);
  const on = useStoredFlag('settings', getPageComments);
  useEffect(() => { void getPageComments().then(() => setReady(true)); }, []);
  return ready && on;
}

export interface PageComments {
  near: NDKEvent[]; // from the user and the network
  others: NDKEvent[];
  asking: boolean;
  askRelays: () => void;
  add: (event: NDKEvent) => void;
}

export function usePageComments(pubkey: string, address: string | null): PageComments {
  const { ndk } = useNDK();
  const relays = useConfiguredRelays();
  const blocks = useBlocks();
  const mutes = useMutes();
  const [events, setEvents] = useState<NostrEvent[]>([]);
  const [network, setNetwork] = useState<Set<string>>(new Set());
  const [asking, setAsking] = useState(false);
  const key = pageKey(address ?? undefined);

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

  const keep = useCallback(async (more: NostrEvent[]) => {
    const [cache, people] = await Promise.all([getPageCache(pubkey), getPeople(pubkey)]);
    const byId = new Map([...(cache?.events ?? []), ...more].map(event => [event.id, event]));
    await savePageCache(pubkey, { at: cache?.at ?? 0, events: [...byId.values()] }, new Set(people));
    await recount(pubkey);
  }, [pubkey]);

  // Only when the user presses the button: the relays then learn which page this is
  const askRelays = useCallback(() => {
    if (!ndk || !address || !relays?.length || asking) return;
    setAsking(true);
    collect(ndk, [{ kinds: [1111 as number], '#I': writtenForms(address), limit: 200 }], relays, 8000, update => {
      if (!update.done) return;
      setAsking(false);
      void keep(update.events.map(event => event.rawEvent() as NostrEvent).filter(event => isPageComment(event)));
    });
  }, [ndk, address, relays, asking, keep]);

  const add = useCallback((event: NDKEvent) => { void keep([event.rawEvent() as NostrEvent]); }, [keep]);

  const [near, others] = useMemo(() => {
    const here = !key ? [] : events
      .filter(event => pageKey(pageOf(event) ?? undefined) === key && !blocks.has(event.pubkey) && !mutes.has(event.pubkey))
      .map(event => new NDKEvent(ndk ?? undefined, event));
    return [here.filter(event => network.has(event.pubkey)), here.filter(event => !network.has(event.pubkey))];
  }, [events, key, blocks, mutes, network, ndk]);

  return { near, others, asking, askRelays, add };
}
