import { useEffect, useState } from 'react';
import type { NDKFilter } from '@nostr-dev-kit/ndk';
import type { NostrEvent } from 'nostr-tools';
import { useNDK } from '../../core/ndk';
import { bytesToHex } from '../../core/keys';
import { holdRelays, signInAt } from '../../core/ndk/instance';
import { draftRelays, lineTo } from '../../core/drafts/relays';
import type { Line } from '../../core/drafts/share';
import { getSavedRelays, relaysKey } from '../../core/store/relays';
import { isNewer } from '../../core/store/ownNewest';
import { isAhead } from '../../core/time';
import { useAccount } from '../context/AccountContext';

const ANSWER_MS = 6000;       // a slow relay may have a newer version, so nothing is sent before
const AGAIN_MS = 60_000;      // after something did not work
const READ_AGAIN_MS = 5000;
const LONGEST_WAIT_MS = 10_000; // however many events come, they are looked at by then
const LONGEST_CALM_MS = 10 * 60_000; // a change is not put off for longer, whatever follows it
const MOST_LETTERS = 300_000; // no copy is longer
const MOST_AHEAD = 20;
const LOOK_MS = 60 * 60_000;  // the list of private relays can change in another app

// What did not work last, for the screen that shows it. undefined: the relays are still being asked.
export interface Trouble { now(): string | null | undefined; tell(what: string | null | undefined): void; listen(listener: () => void): () => void }
export function newTrouble(): Trouble {
  let now: string | null | undefined;
  const listeners = new Set<() => void>();
  return {
    now: () => now,
    tell: what => { now = what; for (const listener of listeners) listener(); },
    listen: listener => { listeners.add(listener); return () => { listeners.delete(listener); }; },
  };
}

export function useSecret(): string {
  const { session } = useAccount();
  return session.status === 'unlocked' ? bytesToHex(session.privkey ?? session.clientKey) : '';
}

// Reads something again whenever one of these places in the storage changes
export function useStored<T>(keys: string[], read: () => Promise<T>, first: T): T {
  const [value, setValue] = useState(first);
  const all = keys.join(' ');
  useEffect(() => {
    let gone = false;
    let turn = 0;
    const load = () => {
      const mine = ++turn; // an older answer may come later
      read().then(found => { if (!gone && mine === turn) setValue(found); }).catch(() => { if (!gone && mine === turn) setTimeout(() => { if (!gone && mine === turn) load(); }, READ_AGAIN_MS); });
    };
    const onStored = (c: Record<string, chrome.storage.StorageChange>) => { if (all.split(' ').some(key => key in c)) load(); };
    load();
    chrome.storage.local.onChanged.addListener(onStored);
    return () => { gone = true; chrome.storage.local.onChanged.removeListener(onStored); };
    // `all` says whose it is
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [all]);
  return value;
}

interface Copies {
  on: boolean;
  pubkey: string;
  filter: NDKFilter;
  keys: string[];     // the places in the storage whose change is news for the relays
  settle: number;     // how long after the last change, so that one save is one copy
  loose?: number;     // up to so much longer, so that nobody can count back from the copy to the change
  settleSlow: number; // the same when a phone signs, which may ask the user each time
  hurry?: string;     // an event of the window after which there is less to wait for
  trouble: Trouble;
  run: (secret: string, events: NostrEvent[], line: Line) => Promise<string | null>; // returns what did not work
}

// Keeps something here and its encrypted copies on the user's relays the same, as long as Nostru is open
export function useCopies({ on, pubkey, filter, keys, settle, settleSlow, loose = 0, hurry, trouble, run }: Copies): void {
  const { ndk } = useNDK();
  const { session } = useAccount();
  const secret = useSecret();
  const slow = session.status === 'unlocked' && !session.privkey;
  const [round, setRound] = useState(0);
  const saved = useStored([relaysKey(pubkey)], async () => (await getSavedRelays(pubkey)).filter(r => r.write).map(r => r.url).sort().join(' '), null as string | null);

  useEffect(() => {
    if (!on || !ndk || !secret || saved === null) return;
    let gone = false;
    let end = () => {};
    let timer: ReturnType<typeof setTimeout> | undefined;
    void (async () => {
      const ask = (): Promise<string[]> => draftRelays(ndk, pubkey).catch(async (e: unknown) => {
        if (gone) return [];
        trouble.tell(e instanceof Error ? e.message : 'Your relays could not be asked.');
        await new Promise(resolve => { timer = setTimeout(resolve, slow ? 10 * AGAIN_MS : AGAIN_MS); });
        return gone ? [] : ask();
      });
      const relays = await ask();
      if (gone) return;
      const free = holdRelays(ndk, relays);
      signInAt(ndk, relays);
      const line = lineTo(ndk, relays, slow);
      const events = new Map<string, NostrEvent>();
      const calm = slow ? settleSlow : settle;
      let ready = false;
      let first = 0; // when the first event came that was not looked at yet
      let changed = 0; // when something changed here first that did not go out yet
      let due = 0;     // and when it goes out. What comes from a relay meanwhile does not hurry it.
      const soon = (ms: number) => {
        if (gone || !ready) return;
        clearTimeout(timer);
        timer = setTimeout(() => {
          first = 0;
          const wait = loose > 0 && Date.now() < due - 500;
          if (!wait) changed = due = 0;
          void run(secret, [...events.values()], { ...line, wait }).catch((e: unknown) => (e instanceof Error ? e.message : 'Something could not be read.')).then(result => {
            if (gone) return;
            trouble.tell(result);
            if (wait) soon(Math.max(0, due - Date.now()));
            else if (result) soon(slow ? 10 * AGAIN_MS : AGAIN_MS); // a phone that is not there would find all the questions later
          });
        }, ms);
      };
      const sub = ndk.subscribe(filter, { closeOnEose: false, groupable: false, relayUrls: relays });
      // Only the newest copy of each counts, whatever a relay sends again and again. Those with a date far ahead stand apart, or they would hide it.
      sub.on('event', event => {
        const copy = event.rawEvent() as NostrEvent;
        const last = Number(copy.tags.find(t => t[0] === 'expiration')?.[1] ?? Infinity);
        if (copy.content.length > MOST_LETTERS || last < Date.now() / 1000) return; // some relays keep what should be gone
        const ahead = isAhead(copy.created_at);
        const place = `${ahead ? `ahead ${copy.id} ` : ''}${copy.tags.find(t => t[0] === 'd')?.[1] ?? ''}`;
        if (!isNewer(copy, events.get(place)) || (ahead && (events.has(place) || [...events.keys()].filter(key => key.startsWith('ahead ')).length >= MOST_AHEAD))) return;
        events.set(place, copy);
        first ||= Date.now();
        soon(Math.max(0, Math.min(1500, first + LONGEST_WAIT_MS - Date.now())));
      });
      const look = slow ? undefined : setInterval(() => { // a phone would ask the user each time
        draftRelays(ndk, pubkey).then(now => { if (!gone && [...now].sort().join() !== [...relays].sort().join()) setRound(n => n + 1); }).catch(() => { /* the next time */ });
      }, LOOK_MS);
      const began = Date.now();
      const waiting = setInterval(() => {
        const answers = sub.eosesSeen.size;
        if (answers < relays.length && (answers === 0 || Date.now() - began < ANSWER_MS)) {
          if (answers === 0 && Date.now() - began > 2 * ANSWER_MS) trouble.tell('None of your relays answered yet.');
          return;
        }
        clearInterval(waiting);
        ready = true;
        soon(0);
      }, 250);
      const onStored = (c: Record<string, chrome.storage.StorageChange>) => {
        if (!keys.some(key => key in c)) return;
        if (!loose) { soon(calm); return; }
        changed ||= Date.now();
        due = Math.min(Date.now() + calm + Math.random() * loose, changed + LONGEST_CALM_MS);
        soon(due - Date.now());
      };
      const onHurry = () => soon(1500);
      chrome.storage.local.onChanged.addListener(onStored);
      if (hurry) window.addEventListener(hurry, onHurry);
      end = () => {
        clearInterval(waiting);
        clearInterval(look);
        sub.stop();
        free();
        chrome.storage.local.onChanged.removeListener(onStored);
        if (hurry) window.removeEventListener(hurry, onHurry);
      };
    })();
    return () => { gone = true; clearTimeout(timer); end(); trouble.tell(undefined); };
    // The rest never changes for an account
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [on, ndk, secret, pubkey, slow, saved, round]);
}
