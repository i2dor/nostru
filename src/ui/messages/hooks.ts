import { useState, useEffect, useCallback, useMemo, useSyncExternalStore } from 'react';
import { useNDK } from '../../core/ndk';
import { useAccount, useRemoteSession } from '../context/AccountContext';
import { bytesToHex } from '../../core/keys';
import { decryptNip17GiftWrap, sendNip17, type Outgoing } from '../../core/dm/nip17';
import { talkOf } from '../../core/dm/talk';
import { decryptNip04, sendNip04 } from '../../core/dm/nip04';
import { findMessageRelays, forgetMessageRelays, relaysIn, safeRelay, MESSAGE_RELAYS_KIND, type MessageRelays, type PeerRelays } from '../../core/dm/relays';
import { followMessages } from '../../core/dm/listening';
import { inboxOf, type Inbox, type InboxState } from '../../core/dm/inbox';
import { localDmSigner } from '../../core/dm/signer';
import { openLine, remoteDmSigner } from '../../core/remote/signer';
import { onPublished } from '../../core/events/fetch';
import { addSeenMessages, getMessageRelays, saveMessageRelays } from '../../core/store/messages';
import { getSavedRelays } from '../../core/store/relays';
import type { DecryptedMessage, TalkMessage, Conversation, DmProtocol } from '../../core/dm/types';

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
        if (opened.has(wrap.id)) return;
        opened.add(wrap.id);
        void decryptNip17GiftWrap(wrap, signer).then(addMessage);
      },
      onOld: event => { void decryptNip04(event, signer).then(addMessage); },
    });

    return () => {
      stop();
      sentListeners.delete(onSent);
    };
  }, [ndk, myPubkey, privkey]);

  const all = inbox ? state.messages : own;
  const messages = useMemo(() => talkOf(all), [all]);
  if (!myPubkey) return [];

  const byPeer: Record<string, TalkMessage[]> = {};
  for (const msg of messages) {
    const peer = msg.from === myPubkey ? msg.to : msg.from;
    (byPeer[peer] ??= []).push(msg);
  }

  return Object.entries(byPeer)
    .map(([peerPubkey, msgs]) => {
      const sorted = [...msgs].sort((a, b) => a.timestamp - b.timestamp);
      return { peerPubkey, messages: sorted, lastMessage: sorted[sorted.length - 1] ?? null };
    })
    .sort((a, b) => (b.lastMessage?.timestamp ?? 0) - (a.lastMessage?.timestamp ?? 0));
}

// Where someone receives private messages; null while Nostru looks
export function usePeerRelays(pubkey: string): { peer: PeerRelays | null; retry: () => void } {
  const { ndk } = useNDK();
  const [peer, setPeer] = useState<PeerRelays | null>(null);
  const [round, setRound] = useState(0);

  useEffect(() => {
    // Not `connected` from useNDK: that waits for every relay, and one that is down would hold this back for good
    if (!ndk || !pubkey) return;
    let gone = false;
    setPeer(null);
    findMessageRelays(ndk, pubkey)
      .catch((): PeerRelays => ({ list: 'uncertain', reads: [] }))
      .then(found => { if (!gone) setPeer(found); });
    return () => { gone = true; };
  }, [ndk, pubkey, round]);

  const retry = useCallback(() => {
    forgetMessageRelays(pubkey);
    setRound(r => r + 1);
  }, [pubkey]);
  return { peer, retry };
}

// The user's own list. The background needs it too, so it is kept in the storage.
export function useOwnMessageRelays(): { list: MessageRelays | null; retry: () => void } {
  const { session } = useAccount();
  const pubkey = session.status === 'unlocked' ? session.account.pubkey : '';
  const { peer, retry } = usePeerRelays(pubkey);
  const [published, setPublished] = useState<MessageRelays | null>(null);
  const list = published ?? peer?.list ?? null;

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

export function useSendDM() {
  const { session } = useAccount();
  const remote = useRemoteSession();

  // Says whether the user's own copy was saved on a relay
  return useCallback(async (
    recipientPubkey: string,
    out: Outgoing,
    protocol: DmProtocol,
    peer: PeerRelays,
  ): Promise<boolean> => {
    if (session.status !== 'unlocked') throw new Error('Wallet locked');
    const myPubkey = session.account.pubkey;
    const saved = (await getSavedRelays(myPubkey)).filter(r => r.write).map(r => r.url);

    // With a signer app one connection serves the whole message
    const line = remote && openLine(remote);
    const signer = line ? remoteDmSigner(line) : localDmSigner(bytesToHex(session.privkey!));
    const show = async (message: DecryptedMessage, copyId: string) => {
      if (remote) await inboxOf(remote).sent(message, copyId);
      else for (const listener of sentListeners) listener(message);
    };
    try {
      if (protocol === 'nip04') {
        if (!('content' in out)) throw new Error('The old kind of messages has no private reactions');
        const relays = [...new Set([...saved, ...peer.reads].map(url => url.replace(/\/$/, '')))];
        const message = await sendNip04(signer, recipientPubkey, out.content, relays);
        await show(message, message.id);
        return true;
      }
      if (!Array.isArray(peer.list)) throw new Error('This person has no message relays');
      const own = (await getMessageRelays(myPubkey)).map(safeRelay).filter(url => url !== null);
      const { message, copyId, copySaved } = await sendNip17(signer, recipientPubkey, out, peer.list, own.length ? own : saved);
      await addSeenMessages(myPubkey, [copyId]); // no notification for it
      await show(message, copyId);
      return copySaved;
    } finally {
      line?.close();
    }
  }, [session, remote]);
}
