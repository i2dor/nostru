import { useCallback, useEffect, useState } from 'react';
import { bytesToHex } from '../../core/keys';
import { askToErase, eraseRequests } from '../../core/dm/erase';
import type { RoomSort } from '../../core/dm/find';
import { safeRelay } from '../../core/dm/relays';
import { archiveRoom, beginCounting, dmRoomsKey, forgetMessages, getDmRooms, isArchived, lastIn, lastsIn, readRoom, setLasts, sortRooms, unreadIn, type DmRooms } from '../../core/store/dmRooms';
import { getMessageRelays } from '../../core/store/messages';
import { getSavedRelays } from '../../core/store/relays';
import type { Conversation, TalkMessage } from '../../core/dm/types';
import { useAccount } from '../context/AccountContext';
import { useSignEvent } from './hooks';

function useKey(): { me: string; secret: string } {
  const { session } = useAccount();
  return session.status === 'unlocked'
    ? { me: session.account.pubkey, secret: bytesToHex(session.privkey ?? session.clientKey) } : { me: '', secret: '' };
}

// null until it is read
export function useDmRooms(): DmRooms | null {
  const { me, secret } = useKey();
  const [state, setState] = useState<DmRooms | null>(null);
  useEffect(() => {
    setState(null);
    if (!me) return;
    let gone = false;
    const load = () => { void getDmRooms(me, secret).then(found => { if (!gone) setState(found); }); };
    const onStored = (c: Record<string, chrome.storage.StorageChange>) => { if (dmRoomsKey(me) in c) load(); };
    load();
    chrome.storage.local.onChanged.addListener(onStored);
    void beginCounting(me, secret).catch(() => { /* begun the next time */ });
    return () => { gone = true; chrome.storage.local.onChanged.removeListener(onStored); };
  }, [me, secret]);
  return state;
}

export function useErase(): (messages: TalkMessage[], onlyHere?: boolean) => Promise<string> {
  const { me, secret } = useKey();
  const sign = useSignEvent();
  // Gone here at once. Then the relays are asked too; what they do with it is up to them. Gives a line when that failed.
  // onlyHere: for strangers. To ask a relay is public, and would tell them that somebody read what they sent.
  return useCallback(async (messages, onlyHere = false) => {
    await forgetMessages(me, secret, messages.flatMap(m => [m.id, ...m.was ?? []]));
    const requests = onlyHere ? [] : eraseRequests(messages, me);
    if (!requests.length) return '';
    const relays = [...await getMessageRelays(me), ...(await getSavedRelays(me)).filter(r => r.write).map(r => r.url)].map(safeRelay).filter(url => url !== null);
    const asked = await askToErase(requests, [...new Set(relays)], sign).catch(() => false);
    return asked ? '' : 'Deleted here. But no relay took the request to delete it there too.';
  }, [me, secret, sign]);
}

// What the list of conversations can do with them
export function useRoomActions() {
  const { me, secret } = useKey();
  const state = useDmRooms();
  const erase = useErase();

  return {
    sort: state?.sort ?? 'new',
    setSort: useCallback((sort: RoomSort) => sortRooms(me, secret, sort), [me, secret]),
    unreadOf: (room: Conversation) => (state ? unreadIn(state, room, me) : 0),
    isArchived: (room: Conversation) => !!state && isArchived(state, room),
    archive: useCallback((room: Conversation, on: boolean) => archiveRoom(me, secret, room, on), [me, secret]),
    erase: useCallback((rooms: Conversation[], onlyHere?: boolean) => erase(rooms.flatMap(room => room.messages), onlyHere), [erase]),
  };
}

// How long what the user writes in a conversation stays; null until that is known
export function useLasts(ids: string[]): { lasts: number | null; setLasts: (lasts: number) => void } {
  const { me, secret } = useKey();
  const state = useDmRooms();
  const all = ids.join(' ');
  return {
    lasts: state && lastsIn(state, ids),
    setLasts: useCallback((lasts: number) => { void setLasts(me, secret, all.split(' '), lasts).catch(() => { /* it shows as it was */ }); }, [me, secret, all]),
  };
}

// A conversation that is on the screen counts as read
export function useReadHere(conversation: Conversation | undefined): void {
  const { me, secret } = useKey();
  const at = conversation ? lastIn(conversation) : 0;
  const ids = conversation?.ids.join(' ') ?? '';
  useEffect(() => {
    if (!me || !at || !ids) return;
    const read = () => { if (document.visibilityState === 'visible') void readRoom(me, secret, ids.split(' '), at).catch(() => { /* it stays unread */ }); };
    read();
    document.addEventListener('visibilitychange', read);
    return () => document.removeEventListener('visibilitychange', read);
  }, [me, secret, ids, at]);
}
