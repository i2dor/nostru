import { useEffect, useState, useSyncExternalStore } from 'react';
import type { NostrEvent } from 'nostr-tools';
import { useNDK } from '../../core/ndk';
import { bytesToHex } from '../../core/keys';
import { holdRelays, signInAt } from '../../core/ndk/instance';
import { DRAFT_CLOSED } from '../../core/drafts/open';
import { draftRelays, forgetCopies, lineTo } from '../../core/drafts/relays';
import { copiesOf, onlyHere, shareDrafts } from '../../core/drafts/share';
import { DRAFT_KIND } from '../../core/drafts/wrap';
import { articlesKey } from '../../core/store/articles';
import { draftsKey } from '../../core/store/drafts';
import { scheduledKey } from '../../core/store/scheduled';
import { changeShared, getSharedDrafts, sharedDraftsKey } from '../../core/store/sharedDrafts';
import { uploadsKey } from '../../core/store/uploads';
import { useAccount } from '../context/AccountContext';

const SETTLE_MS = 3000;       // after the last change, so that one save is one copy
const ANSWER_MS = 6000;       // a slow relay may have a newer version, so nothing is sent before
const AGAIN_MS = 60_000;      // after something did not work

// What did not work last, for the screen with the drafts. undefined: the relays are still being asked.
let problem: string | null | undefined;
const listeners = new Set<() => void>();
const tell = (now: string | null | undefined) => { problem = now; for (const listener of listeners) listener(); };
const listen = (listener: () => void) => { listeners.add(listener); return () => { listeners.delete(listener); }; };

function useSecret(): string {
  const { session } = useAccount();
  return session.status === 'unlocked' ? bytesToHex(session.privkey ?? session.clientKey) : '';
}

function useIsOn(pubkey: string): boolean {
  const [on, setOn] = useState(false);
  useEffect(() => {
    let gone = false;
    const load = () => { void getSharedDrafts(pubkey).then(state => { if (!gone) setOn(state.on); }); };
    const onStored = (c: Record<string, chrome.storage.StorageChange>) => { if (sharedDraftsKey(pubkey) in c) load(); };
    load();
    chrome.storage.local.onChanged.addListener(onStored);
    return () => { gone = true; chrome.storage.local.onChanged.removeListener(onStored); };
  }, [pubkey]);
  return on;
}

// Keeps the drafts here and on the user's relays the same, as long as Nostru is open. Shows nothing.
export function ShareDrafts({ pubkey }: { pubkey: string }) {
  const { ndk } = useNDK();
  const { session } = useAccount();
  const secret = useSecret();
  const on = useIsOn(pubkey);
  const slow = session.status === 'unlocked' && !session.privkey;

  useEffect(() => {
    if (!on || !ndk || !secret) return;
    let gone = false;
    let end = () => {};
    let timer: ReturnType<typeof setTimeout> | undefined;
    void (async () => {
      const relays = await draftRelays(ndk, pubkey);
      if (gone) return;
      const free = holdRelays(ndk, relays);
      signInAt(ndk, relays);
      const line = lineTo(ndk, relays, slow);
      const events = new Map<string, NostrEvent>();
      let ready = false;
      const soon = (ms: number) => {
        if (gone || !ready) return;
        clearTimeout(timer);
        timer = setTimeout(() => {
          void shareDrafts(pubkey, secret, [...events.values()], line).catch(() => 'The drafts could not be read.').then(result => {
            if (gone) return;
            tell(result);
            if (result) soon(slow ? 10 * AGAIN_MS : AGAIN_MS); // a phone that is not there would find all the questions later
          });
        }, ms);
      };
      const sub = ndk.subscribe({ kinds: [DRAFT_KIND as number], authors: [pubkey] }, { closeOnEose: false, groupable: false, relayUrls: relays });
      sub.on('event', event => { events.set(event.id, event.rawEvent() as NostrEvent); soon(SETTLE_MS / 2); });
      const began = Date.now();
      const waiting = setInterval(() => {
        const answers = sub.eosesSeen.size;
        if (answers < relays.length && (answers === 0 || Date.now() - began < ANSWER_MS)) {
          if (answers === 0 && Date.now() - began > 2 * ANSWER_MS) tell('None of your relays answered yet.');
          return;
        }
        clearInterval(waiting);
        ready = true;
        soon(0);
      }, 250);
      const keys = [draftsKey(pubkey), articlesKey(pubkey), scheduledKey(pubkey), uploadsKey(pubkey)];
      const onStored = (c: Record<string, chrome.storage.StorageChange>) => { if (keys.some(key => key in c)) soon(SETTLE_MS); };
      const onClosed = () => soon(SETTLE_MS / 2);
      chrome.storage.local.onChanged.addListener(onStored);
      window.addEventListener(DRAFT_CLOSED, onClosed);
      end = () => {
        clearInterval(waiting);
        sub.stop();
        free();
        chrome.storage.local.onChanged.removeListener(onStored);
        window.removeEventListener(DRAFT_CLOSED, onClosed);
      };
    })();
    return () => { gone = true; clearTimeout(timer); end(); tell(undefined); };
  }, [on, ndk, secret, pubkey, slow]);

  return null;
}

// For the screen: whether it is on, and what is not on the relays yet
export function useSharedDrafts() {
  const { ndk } = useNDK();
  const { session } = useAccount();
  const pubkey = session.status === 'unlocked' ? session.account.pubkey : '';
  const secret = useSecret();
  const on = useIsOn(pubkey);
  const trouble = useSyncExternalStore(listen, () => problem);
  const [left, setLeft] = useState<{ yet: string[]; large: string[]; copies: number }>({ yet: [], large: [], copies: 0 });

  useEffect(() => {
    if (!pubkey) return;
    let gone = false;
    const load = () => {
      void Promise.all([onlyHere(pubkey, secret), copiesOf(pubkey)]).then(([here, copies]) => { if (!gone) setLeft({ ...here, copies: copies.length }); }).catch(() => { /* counted at the next change */ });
    };
    const keys = [draftsKey(pubkey), articlesKey(pubkey), scheduledKey(pubkey), uploadsKey(pubkey), sharedDraftsKey(pubkey)];
    const onStored = (c: Record<string, chrome.storage.StorageChange>) => { if (keys.some(key => key in c)) load(); };
    load();
    chrome.storage.local.onChanged.addListener(onStored);
    return () => { gone = true; chrome.storage.local.onChanged.removeListener(onStored); };
  }, [pubkey, secret]);

  const turn = (to: boolean) => changeShared(pubkey, before => ({ ...before, on: to }));
  const forget = async () => {
    if (!ndk) throw new Error('Nostru is not connected yet. Try again in a moment.');
    await forgetCopies(ndk, await copiesOf(pubkey), await draftRelays(ndk, pubkey));
    await changeShared(pubkey, before => ({ ...before, copies: {}, gone: [] }));
  };
  return { on, trouble, ...left, turn, forget };
}
