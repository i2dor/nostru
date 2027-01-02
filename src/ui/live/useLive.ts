import { useEffect, useMemo, useRef, useState } from 'react';
import type { NDKEvent, NDKFilter } from '@nostr-dev-kit/ndk';
import { holdRelays, useNDK } from '../../core/ndk';
import { addressOf } from '../../core/events/deletion';
import { LIVE_CHAT_KIND, LIVE_KIND, readLive, type Live } from '../../core/events/live';
import { resolveLud16 } from '../../core/wallet/lnurl';
import type { ReceiptKey } from '../../core/events/receipt';
import { useFeed, useProfile } from '../feed/hooks';

const NOW_MS = 60_000;
const SHOW_MS = 250;
const AT_FIRST = 200;
const MOST = 600;
const POSTS = 20;
const CLOCK = 120; // seconds that somebody's clock may be ahead

export const seconds = () => Math.floor(Date.now() / 1000);

// The event as it is now: whoever is live changes its title, its state and the number of viewers
export function useLive(opened: NDKEvent): { event: NDKEvent; live: Live | null } {
  const identifier = opened.tags.find(t => t[0] === 'd')?.[1] ?? '';
  const { events } = useFeed({ kinds: [LIVE_KIND as number], authors: [opened.pubkey], '#d': [identifier], limit: 1 }, true);
  const [now, setNow] = useState(seconds);
  useEffect(() => {
    const tick = setInterval(() => setNow(seconds()), NOW_MS);
    return () => clearInterval(tick);
  }, []);
  const address = addressOf(opened);
  const event = events.reduce((best, ev) => (addressOf(ev) === address && (ev.created_at ?? 0) > (best.created_at ?? 0) ? ev : best), opened);
  const live = useMemo(() => readLive(event, now), [event, now]);
  return { event, live };
}

// What is written in the chat and the zaps, the oldest first, as they come in
export function useLiveChat(address: string | undefined, host: string | undefined, relays: string[] | null): { events: NDKEvent[]; asked: boolean; posts: string[] } {
  const { ndk } = useNDK();
  const found = useRef(new Map<string, NDKEvent>());
  const [state, setState] = useState<{ events: NDKEvent[]; asked: boolean }>({ events: [], asked: false });
  const key = JSON.stringify(relays);
  const [posts, setPosts] = useState<string[]>([]);

  // First, since the questions below go to these relays
  useEffect(() => {
    if (!ndk || !relays?.length) return;
    const letGo = holdRelays(ndk, relays);
    return () => { setTimeout(letGo, 1000); }; // whoever opens it again at once keeps the connection
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ndk, key]);

  useEffect(() => {
    if (!ndk || !address || !relays?.length) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let asked = false;
    const show = () => {
      timer = undefined;
      const events = Array.from(found.current.values()).sort((a, b) => (a.created_at ?? 0) - (b.created_at ?? 0));
      if (events.length > MOST) found.current = new Map(events.slice(-MOST).map(ev => [ev.id, ev]));
      setState({ events: events.slice(-MOST), asked });
    };
    const soon = () => { timer ??= setTimeout(show, SHOW_MS); };
    const sub = ndk.subscribe(
      { kinds: [LIVE_CHAT_KIND, 9735] as number[], '#a': [address], limit: AT_FIRST },
      { closeOnEose: false, groupable: false, relayUrls: relays },
    );
    sub.on('event', (event: NDKEvent) => {
      if ((event.created_at ?? 0) > seconds() + CLOCK) return; // it would stay at the end for good
      found.current.set(event.id, event);
      soon();
    });
    sub.on('eose', () => { asked = true; soon(); });
    const wait = setTimeout(() => { asked = true; soon(); }, 6000);
    return () => {
      clearTimeout(timer);
      clearTimeout(wait);
      sub.stop();
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ndk, address, key]);

  // The host tells people about the live in posts. A zap on one of them, from any app, is a zap in the live.
  const postKey = posts.join(',');
  useEffect(() => {
    if (!ndk || !address || !host || !relays?.length) return;
    const sub = ndk.subscribe({ kinds: [1], authors: [host], '#q': [address], limit: POSTS } as NDKFilter, { closeOnEose: false, groupable: false, relayUrls: relays });
    sub.on('event', (post: NDKEvent) => {
      if (post.pubkey === host && post.tags.some(t => t[0] === 'q' && t[1] === address)) setPosts(before => (before.includes(post.id) || before.length >= POSTS ? before : [...before, post.id]));
    });
    return () => { sub.stop(); };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ndk, address, host, key]);
  useEffect(() => {
    if (!ndk || !postKey || !relays?.length) return;
    const sub = ndk.subscribe({ kinds: [9735], '#e': postKey.split(','), limit: AT_FIRST } as NDKFilter, { closeOnEose: false, groupable: false, relayUrls: relays });
    sub.on('event', (event: NDKEvent) => {
      if ((event.created_at ?? 0) > seconds() + CLOCK || found.current.has(event.id)) return;
      found.current.set(event.id, event);
      setState(before => ({ ...before, events: Array.from(found.current.values()).sort((a, b) => (a.created_at ?? 0) - (b.created_at ?? 0)).slice(-MOST) }));
    });
    return () => { sub.stop(); };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ndk, postKey, key]);

  return { ...state, posts };
}

const keys = new Map<string, Promise<string | null>>();

// The key with which the wallet service of the host signs receipts. Asked from that service, so only for someone who takes part.
export function useReceiptKey(host: string | undefined, takesPart: boolean): string | null {
  return useReceiptService(host, takesPart).service?.key ?? null;
}

// 'known' once the service has answered
export function useReceiptService(host: string | undefined, takesPart: boolean): { known: boolean; service: ReceiptKey | null } {
  const address = useProfile(host ?? '')?.lud16;
  const [known, setKnown] = useState<{ address: string; key: string | null } | null>(null);
  useEffect(() => {
    if (!address || !takesPart) return;
    let gone = false;
    if (!keys.has(address)) {
      keys.set(address, resolveLud16(address).then(found => (/^[0-9a-f]{64}$/.test(found.nostrPubkey ?? '') ? found.nostrPubkey! : null)).catch(() => { keys.delete(address); return null; }));
    }
    void keys.get(address)!.then(key => { if (!gone) setKnown({ address, key }); });
    return () => { gone = true; };
  }, [address, takesPart]);
  return useMemo(() => (known && known.address === address
    ? { known: true, service: known.key ? { key: known.key, address: known.address } : null } : { known: false, service: null }), [known, address]);
}
