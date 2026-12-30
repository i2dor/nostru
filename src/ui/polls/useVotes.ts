import { useEffect, useState } from 'react';
import type { NDKEvent } from '@nostr-dev-kit/ndk';
import { collect } from '../../core/events/collect';
import { History } from '../../core/events/history';
import { VOTE_KIND, type Poll } from '../../core/events/poll';
import { useNDK } from '../../core/ndk';

const PAGE = 500;
const MAX_PAGES = 10;
const WAIT_MS = 5000;

export interface Votes { events: NDKEvent[]; done: boolean }

// The votes of a poll, page by page from each relay. null relays: do not ask.
export function useVotes(id: string, poll: Poll | null, relays: string[] | null, round: number): Votes {
  const { ndk } = useNDK();
  const [votes, setVotes] = useState<Votes>({ events: [], done: false });
  const key = JSON.stringify(relays);
  const endsAt = poll?.endsAt;

  useEffect(() => {
    if (!ndk || !relays?.length) return;
    let gone = false;
    const stops = new Set<() => void>();
    const history = new History<NDKEvent>((url, until) => new Promise(resolve => {
      const last = until ?? endsAt;
      const filter = { kinds: [VOTE_KIND as number], '#e': [id], limit: PAGE, ...(last === undefined ? {} : { until: last }) };
      stops.add(collect(ndk, [filter], [url], WAIT_MS, page => {
        if (page.done) resolve({ events: page.events, answered: page.answered > 0 });
      }));
    }));
    setVotes(before => ({ ...before, done: false }));
    history.add(relays);
    void (async () => {
      const all = () => history.all();
      for (let page = 0; page < MAX_PAGES && !history.over && !gone; page++) {
        await history.older(() => { if (!gone) setVotes({ events: all(), done: false }); });
      }
      if (!gone) setVotes({ events: all(), done: true });
    })();
    return () => {
      gone = true;
      for (const stop of stops) stop();
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ndk, id, key, endsAt, round]);

  return votes;
}
