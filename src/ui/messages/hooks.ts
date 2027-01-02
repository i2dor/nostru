import { useState, useEffect, useCallback, useMemo, useSyncExternalStore } from 'react';
import { useNDK } from '../../core/ndk';
import { useAccount, useRemoteSession } from '../context/AccountContext';
import { bytesToHex } from '../../core/keys';
import { decryptNip17GiftWrap, sendNip17, writeRumor, type Outgoing, type OwnCopy, type Rumor } from '../../core/dm/nip17';
import { roomsOf } from '../../core/dm/rooms';
import { talkOf } from '../../core/dm/talk';
import { decryptNip04, sendNip04 } from '../../core/dm/nip04';
import { findMessageRelays, forgetMessageRelays, relaysIn, safeRelay, MESSAGE_RELAYS_KIND, type MessageRelays, type PeerRelays } from '../../core/dm/relays';
import { expiryIn, isOver, nextOver, roomsWithout } from '../../core/dm/expiry';
import { rememberEnvelope } from '../../core/dm/erase';
import { withoutGone } from '../../core/store/dmRooms';
import { useDmRooms } from './rooms';
import { useBlocks } from '../feed/hooks';
import { followMessages } from '../../core/dm/listening';
import { inboxOf, type Inbox, type InboxState } from '../../core/dm/inbox';
import { localDmSigner } from '../../core/dm/signer';
import { openLine, remoteDmSigner } from '../../core/remote/signer';
import { onPublished } from '../../core/events/fetch';
import { lookForNews } from '../../core/notify/look';
import { addSeenMessages, getMessageRelays, saveMessageRelays } from '../../core/store/messages';
import { getSavedRelays } from '../../core/store/relays';
import { getKeptNotes, keepNotes, keptNotesKey, mergeNotes } from '../../core/store/keptNotes';
import { keepReminders } from '../../core/notify/reminders';
import { notesOf } from '../../core/dm/notes';
import type { EventTemplate, NostrEvent } from 'nostr-tools';
import type { DecryptedMessage, Conversation, DmProtocol } from '../../core/dm/types';

// A message that was just sent shows at once, without waiting for a relay to give it back
const sentListeners = new Set<(message: DecryptedMessage) => void>();

const NOTHING: InboxState = { on: false, opening: false, messages: [], sealed: 0, error: '' };
const noView = () => () => {};
const noState = () => NOTHING;

// The messages of an account whose key is in a signer app; null when Nostru has the key
export function useInbox(): { inbox: Inbox | null; state: InboxState } {
  const remote = useRemoteSession();
  const { ndk } = useNDK();
  const inbox = useMemo(() => remote && inboxOf(remote), [remote]);
  useEffect(() => { if (inbox && ndk) inbox.connect(ndk); }, [inbox, ndk]);
  const state = useSyncExternalStore(inbox?.subscribe ?? noView, inbox?.getState ?? noState);
  return { inbox, state };
}

// The copy of the notes to oneself on this computer; null until it is read
export function useKeptNotes(): DecryptedMessage[] | null {
  const { session } = useAccount();
  const me = session.status === 'unlocked' ? session.account.pubkey : '';
  const secret = session.status === 'unlocked' ? bytesToHex(session.privkey ?? session.clientKey) : '';
  const [kept, setKept] = useState<DecryptedMessage[] | null>(null);
  useEffect(() => {
    setKept(null);
    if (!me) return;
    let gone = false;
    const load = () => { void getKeptNotes(me, secret).then(notes => { if (!gone) setKept(notes); }); };
    const onStored = (c: Record<string, chrome.storage.StorageChange>) => { if (keptNotesKey(me) in c) load(); };
    load();
    chrome.storage.local.onChanged.addListener(onStored);
    return () => { gone = true; chrome.storage.local.onChanged.removeListener(onStored); };
  }, [me, secret]);
  return kept;
}

const KEEP_AFTER_MS = 300; // relays send what they hold in one go

const LONGEST_MS = 24 * 3600 * 1000; // a timer of more than 24 days would go off at once

// The time, again whenever one of these messages goes away
function useTimeFor(messages: DecryptedMessage[]): number {
  const [now, setNow] = useState(() => Math.floor(Date.now() / 1000));
  useEffect(() => {
    const at = nextOver(messages, now);
    if (at === null) return;
    const timer = setTimeout(() => setNow(Math.floor(Date.now() / 1000)), Math.min(LONGEST_MS, Math.max(0, at * 1000 - Date.now()) + 50));
    return () => clearTimeout(timer);
  }, [messages, now]);
  return now;
}

export function useConversations(): Conversation[] {
  const { session } = useAccount();
  const { ndk } = useNDK();
  const { inbox, state } = useInbox();
  const [own, setMessages] = useState<DecryptedMessage[]>([]);

  const myPubkey = session.status === 'unlocked' ? session.account.pubkey : '';
  const privkey = session.status === 'unlocked' ? session.privkey : null;

  useEffect(() => {
    if (!ndk || !privkey || !myPubkey) return;
    const signer = localDmSigner(bytesToHex(privkey));

    function addMessage(msg: DecryptedMessage | null) {
      if (msg) setMessages(prev => prev.some(m => m.id === msg.id) ? prev : [...prev, msg]);
    }
    const onSent = (message: DecryptedMessage) => { if (message.from === myPubkey) addMessage(message); };
    sentListeners.add(onSent);

    const opened = new Set<string>(); // the same one can come from several relays
    const stop = followMessages(ndk, myPubkey, privkey, {
      onWrap: wrap => {
        if (opened.has(wrap.id) || isOver(expiryIn(wrap.tags))) return;
        opened.add(wrap.id);
        lookForNews();
        void decryptNip17GiftWrap(wrap, signer).then(message => {
          if (message) rememberEnvelope(message.id, wrap.id);
          addMessage(message);
        });
      },
      onOld: event => { lookForNews(); void decryptNip04(event, signer).then(addMessage); },
    });

    return () => {
      stop();
      sentListeners.delete(onSent);
    };
  }, [ndk, myPubkey, privkey]);

  // Relays may drop old messages. Notes to oneself stay, in the copy on this computer.
  const found = inbox ? state.messages : own;
  const kept = useKeptNotes();
  const secret = session.status === 'unlocked' ? bytesToHex(session.privkey ?? session.clientKey) : '';
  useEffect(() => {
    const lasting = found.filter(m => m.expires === undefined);
    if (!kept || !myPubkey || mergeNotes(kept, lasting, myPubkey) === kept) return;
    const timer = setTimeout(() => { void keepNotes(myPubkey, secret, lasting).catch(() => { /* no room left: the relays still have them */ }); }, KEEP_AFTER_MS);
    return () => clearTimeout(timer);
  }, [kept, found, myPubkey, secret]);

  const gone = useDmRooms()?.gone;
  const blocks = useBlocks();
  const now = useTimeFor(found);
  const all = useMemo(() => {
    if (!myPubkey || !gone) return []; // or what was deleted would show for a moment
    const ids = new Set(found.map(m => m.id));
    return withoutGone(roomsOf(talkOf([...found, ...(kept ?? []).filter(m => !ids.has(m.id))], myPubkey), myPubkey, blocks), new Set(gone));
  }, [found, kept, myPubkey, gone, blocks]);
  const rooms = useMemo(() => roomsWithout(all, m => isOver(m.expires, Math.max(now, Math.floor(Date.now() / 1000)))), [all, now]);

  // Chrome's alarms for the reminders on them
  const reminders = kept && notesOf(rooms.find(room => room.id === myPubkey)?.messages ?? []).flatMap(note => note.reminder?.at ?? []).join();
  useEffect(() => {
    if (myPubkey && reminders !== null) void keepReminders(myPubkey, reminders ? reminders.split(',').map(Number) : []);
  }, [myPubkey, reminders]);
  return rooms;
}

const NO_ANSWER: PeerRelays = { list: 'uncertain', reads: [] };

// Where these people receive private messages; null while Nostru looks
export function useRelaysOf(people: string[]): { relays: Map<string, PeerRelays> | null; retry: () => void } {
  const { ndk } = useNDK();
  const [relays, setRelays] = useState<Map<string, PeerRelays> | null>(null);
  const [round, setRound] = useState(0);
  const id = people.join();

  useEffect(() => {
    // Not `connected` from useNDK: that waits for every relay, and one that is down would hold this back for good
    if (!ndk || !id) return;
    let gone = false;
    setRelays(null);
    void Promise.all(id.split(',').map(async pubkey => [pubkey, await findMessageRelays(ndk, pubkey).catch(() => NO_ANSWER)] as const))
      .then(found => { if (!gone) setRelays(new Map(found)); });
    return () => { gone = true; };
  }, [ndk, id, round]);

  const retry = useCallback(() => {
    for (const pubkey of id.split(',')) forgetMessageRelays(pubkey);
    setRound(r => r + 1);
  }, [id]);
  return { relays, retry };
}

// The user's own list. The background needs it too, so it is kept in the storage.
export function useOwnMessageRelays(): { list: MessageRelays | null; retry: () => void } {
  const { session } = useAccount();
  const pubkey = session.status === 'unlocked' ? session.account.pubkey : '';
  const { relays: found, retry } = useRelaysOf(pubkey ? [pubkey] : []);
  const [published, setPublished] = useState<MessageRelays | null>(null);
  const list = published ?? found?.get(pubkey)?.list ?? null;

  useEffect(() => onPublished((author, kind, event) => {
    if (author !== pubkey || kind !== MESSAGE_RELAYS_KIND) return;
    const relays = relaysIn(event.tags);
    setPublished(relays.length ? relays : 'none');
  }), [pubkey]);

  useEffect(() => {
    if (!pubkey || !list || list === 'uncertain') return;
    void saveMessageRelays(pubkey, list === 'none' ? [] : list);
  }, [pubkey, list]);

  return { list, retry };
}

export interface Sent {
  copy: OwnCopy;
  missed: string[];     // who did not get it, though they have message relays
  rumor: Rumor | null;  // to send the very same message again
}

export function useSendDM() {
  const { session } = useAccount();
  const remote = useRemoteSession();

  return useCallback(async (people: string[], out: Outgoing | Rumor, protocol: DmProtocol, relays: Map<string, PeerRelays>, only: string[] = people): Promise<Sent> => {
    if (session.status !== 'unlocked') throw new Error('Wallet locked');
    const myPubkey = session.account.pubkey;
    const saved = (await getSavedRelays(myPubkey)).filter(r => r.write).map(r => r.url);

    // With a signer app one connection serves the whole message
    const line = remote && openLine(remote);
    const signer = line ? remoteDmSigner(line) : localDmSigner(bytesToHex(session.privkey!));
    const show = async (message: DecryptedMessage, copyId: string) => {
      if (copyId !== message.id) rememberEnvelope(message.id, copyId);
      if (remote) await inboxOf(remote).sent(message, copyId);
      else for (const listener of sentListeners) listener(message);
    };
    try {
      if (protocol === 'nip04') {
        if (!('content' in out) || 'kind' in out) throw new Error('The old kind of messages takes only words');
        const urls = [...new Set([...saved, ...relays.get(people[0])?.reads ?? []].map(url => url.replace(/\/$/, '')))];
        const message = await sendNip04(signer, people[0], out.content, urls);
        await show(message, message.id);
        return { copy: 'kept', missed: [], rumor: null };
      }
      const to = only.flatMap(pubkey => {
        const list = relays.get(pubkey)?.list;
        return Array.isArray(list) || pubkey === myPubkey ? { pubkey, relays: Array.isArray(list) ? list : [] } : [];
      });
      if (to.length === 0) throw new Error(people.length > 1 ? 'Nobody in this group has message relays' : 'This person has no message relays');
      const own = (await getMessageRelays(myPubkey)).map(safeRelay).filter(url => url !== null);
      const rumor = 'kind' in out ? out : writeRumor(out, people, myPubkey);
      const { message, missed, copyId, copy } = await sendNip17(signer, rumor, to, own.length ? own : saved, own.length ? saved : []);
      await addSeenMessages(myPubkey, [copyId]); // no notification for it
      await show(message, copyId);
      return { copy, missed, rumor };
    } finally {
      line?.close();
    }
  }, [session, remote]);
}

// Signs with the account's key, for the servers that want to know whose file they keep
export function useSignEvent(): (event: EventTemplate) => Promise<NostrEvent> {
  const { session } = useAccount();
  const remote = useRemoteSession();
  return useCallback(async event => {
    if (session.status !== 'unlocked') throw new Error('Wallet locked');
    if (!remote) return localDmSigner(bytesToHex(session.privkey!)).sign(event);
    const line = openLine(remote);
    try {
      return await remoteDmSigner(line).sign(event);
    } finally {
      line.close();
    }
  }, [session, remote]);
}
