import { useState, useEffect, useCallback } from 'react';
import type { NDKEvent } from '@nostr-dev-kit/ndk';
import { useNDK } from '../../core/ndk';
import { useAccount } from '../context/AccountContext';
import { bytesToHex } from '../../core/keys';
import { decryptNip17GiftWrap, sendNip17 } from '../../core/dm/nip17';
import { decryptNip04, sendNip04 } from '../../core/dm/nip04';
import { findMessageRelays, forgetMessageRelays, relaysIn, safeRelay, MESSAGE_RELAYS_KIND, type MessageRelays, type PeerRelays } from '../../core/dm/relays';
import { listenForWraps } from '../../core/dm/socket';
import { onPublished } from '../../core/events/fetch';
import { addSeenMessages, getMessageRelays, saveMessageRelays } from '../../core/store/messages';
import { getSavedRelays } from '../../core/store/relays';
import type { DecryptedMessage, Conversation, DmProtocol } from '../../core/dm/types';

const TRY_AGAIN_MS = 20_000;

// A message that was just sent shows at once, without waiting for a relay to give it back
const sentListeners = new Set<(message: DecryptedMessage) => void>();

const samePlace = (url: string) => url.replace(/\/+$/, '').toLowerCase();

// Listens to one relay for as long as Nostru is open, also after the connection breaks
function keepListening(url: string, pubkey: string, key: Uint8Array, onEvent: (wrap: Parameters<typeof decryptNip17GiftWrap>[0]) => void): () => void {
  let stop = () => {};
  let timer: ReturnType<typeof setTimeout> | undefined;
  let over = false;
  const start = () => {
    stop = listenForWraps(url, pubkey, key, undefined, {
      onEvent,
      onGone: () => { if (!over) timer = setTimeout(start, TRY_AGAIN_MS); },
    });
  };
  start();
  return () => {
    over = true;
    clearTimeout(timer);
    stop();
  };
}

export function useConversations(): Conversation[] {
  const { session } = useAccount();
  const { ndk } = useNDK();
  const [messages, setMessages] = useState<DecryptedMessage[]>([]);

  const myPubkey = session.status === 'unlocked' ? session.account.pubkey : '';
  const privkey = session.status === 'unlocked' ? session.privkey : null;

  useEffect(() => {
    if (!ndk || !privkey || !myPubkey) return;
    const privkeyHex = bytesToHex(privkey);

    function addMessage(msg: DecryptedMessage) {
      setMessages(prev => prev.some(m => m.id === msg.id) ? prev : [...prev, msg]);
    }

    const opened = new Set<string>(); // the same one can come from several relays
    function openWrap(wrap: Parameters<typeof decryptNip17GiftWrap>[0]) {
      if (opened.has(wrap.id)) return;
      opened.add(wrap.id);
      const msg = decryptNip17GiftWrap(wrap, privkeyHex, myPubkey);
      if (msg) addMessage(msg);
    }

    const onSent = (message: DecryptedMessage) => { if (message.from === myPubkey) addMessage(message); };
    sentListeners.add(onSent);

    const sub17 = ndk.subscribe(
      { kinds: [1059 as number], '#p': [myPubkey] },
      { closeOnEose: false },
    );
    sub17.on('event', (ev: NDKEvent) => openWrap(ev.rawEvent() as Parameters<typeof decryptNip17GiftWrap>[0]));

    // The user may receive messages on relays that are not in the settings, chosen in another app
    let listening = new Map<string, () => void>();
    let stopped = false;
    async function followMessageRelays() {
      const shared = new Set([...ndk!.pool.relays.values()].map(relay => samePlace(relay.url)));
      const extra = (await getMessageRelays(myPubkey)).filter(url => !shared.has(samePlace(url)));
      if (stopped) return;
      const next = new Map(extra.map(url => [url, listening.get(url) ?? keepListening(url, myPubkey, privkey!, openWrap)]));
      for (const [url, stop] of listening) if (!next.has(url)) stop();
      listening = next;
    }
    void followMessageRelays();
    const onStored = (changes: Record<string, unknown>, area: string) => {
      if (area === 'local' && `dmRelays:${myPubkey}` in changes) void followMessageRelays();
    };
    chrome.storage.onChanged.addListener(onStored);

    const sub04In = ndk.subscribe(
      { kinds: [4 as number], '#p': [myPubkey] },
      { closeOnEose: false },
    );
    sub04In.on('event', async (ev: NDKEvent) => {
      const msg = await decryptNip04(ev.rawEvent() as Parameters<typeof decryptNip04>[0], myPubkey, privkeyHex);
      if (msg) addMessage(msg);
    });

    const sub04Out = ndk.subscribe(
      { kinds: [4 as number], authors: [myPubkey] },
      { closeOnEose: false },
    );
    sub04Out.on('event', async (ev: NDKEvent) => {
      const msg = await decryptNip04(ev.rawEvent() as Parameters<typeof decryptNip04>[0], myPubkey, privkeyHex);
      if (msg) addMessage(msg);
    });

    return () => {
      stopped = true;
      sub17.stop(); sub04In.stop(); sub04Out.stop();
      for (const stop of listening.values()) stop();
      chrome.storage.onChanged.removeListener(onStored);
      sentListeners.delete(onSent);
    };
  }, [ndk, myPubkey, privkey]);

  if (!myPubkey) return [];

  const byPeer: Record<string, DecryptedMessage[]> = {};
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
  const pubkey = session.status === 'unlocked' && session.privkey ? session.account.pubkey : '';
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

  // Says whether the user's own copy was saved on a relay
  return useCallback(async (
    recipientPubkey: string,
    content: string,
    protocol: DmProtocol,
    peer: PeerRelays,
  ): Promise<boolean> => {
    if (session.status !== 'unlocked') throw new Error('Wallet locked');
    if (!session.privkey) throw new Error('Private messages do not work with a signer app yet');
    const privkeyHex = bytesToHex(session.privkey);
    const myPubkey = session.account.pubkey;
    const saved = (await getSavedRelays(myPubkey)).filter(r => r.write).map(r => r.url);

    if (protocol === 'nip04') {
      const relays = [...new Set([...saved, ...peer.reads].map(url => url.replace(/\/$/, '')))];
      const message = await sendNip04(privkeyHex, recipientPubkey, content, relays);
      for (const listener of sentListeners) listener(message);
      return true;
    }
    if (!Array.isArray(peer.list)) throw new Error('This person has no message relays');
    const own = (await getMessageRelays(myPubkey)).map(safeRelay).filter(url => url !== null);
    const { message, copyId, copySaved } = await sendNip17(privkeyHex, recipientPubkey, content, peer.list, own.length ? own : saved);
    await addSeenMessages(myPubkey, [copyId]); // no notification for it
    for (const listener of sentListeners) listener(message);
    return copySaved;
  }, [session]);
}
