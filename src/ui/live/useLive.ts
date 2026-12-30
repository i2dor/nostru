import { useEffect, useMemo, useRef, useState } from 'react';
import type { NDKEvent } from '@nostr-dev-kit/ndk';
import { useNDK } from '../../core/ndk';
import { addressOf } from '../../core/events/deletion';
import { LIVE_CHAT_KIND, LIVE_KIND, readLive, type Live } from '../../core/events/live';
import { useFeed } from '../feed/hooks';

const NOW_MS = 60_000;
const SHOW_MS = 250;
const AT_FIRST = 200;
const MOST = 600;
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
export function useLiveChat(address: string | undefined, relays: string[] | null): { events: NDKEvent[]; asked: boolean } {
  const { ndk } = useNDK();
  const found = useRef(new Map<string, NDKEvent>());
  const [state, setState] = useState<{ events: NDKEvent[]; asked: boolean }>({ events: [], asked: false });
  const key = JSON.stringify(relays);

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

  return state;
}
