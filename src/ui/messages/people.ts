import { useCallback, useEffect, useState } from 'react';
import { bytesToHex } from '../../core/keys';
import { acceptPeople, dmPeopleKey, getDmPeople, hideRoom, isHidden, isRoomWelcome, isTrusted, keepFollows, pinRoom, showHiddenRooms, type DmPeople } from '../../core/store/dmPeople';
import type { Conversation } from '../../core/dm/types';
import { useAccount } from '../context/AccountContext';
import { useFollows } from '../feed/hooks';

const NOBODY_YET: DmPeople = { follows: null, accepted: [], pinned: [], hidden: [] };

// Whose conversations are shown, whose are pinned, and who still waits to be let in
export function useDmPeople(conversations: Conversation[]) {
  const { session } = useAccount();
  const me = session.status === 'unlocked' ? session.account.pubkey : '';
  const secret = session.status === 'unlocked' ? bytesToHex(session.privkey ?? session.clientKey) : '';
  const [read, setRead] = useState<{ of: string; people: DmPeople } | null>(null);
  const people = read?.of === me ? read.people : NOBODY_YET;
  const { list: follows } = useFollows(me || null);

  useEffect(() => {
    if (!me) return;
    let gone = false;
    const load = () => { void getDmPeople(me, secret).then(found => { if (!gone) setRead({ of: me, people: found }); }); };
    const onStored = (c: Record<string, chrome.storage.StorageChange>) => { if (dmPeopleKey(me) in c) load(); };
    load();
    chrome.storage.local.onChanged.addListener(onStored);
    return () => { gone = true; chrome.storage.local.onChanged.removeListener(onStored); };
  }, [me, secret]);

  // The background asks this list before it says that a message came
  useEffect(() => { if (me && follows) void keepFollows(me, secret, follows); }, [me, secret, follows]);
  const answered = conversations.filter(c => c.messages.some(m => m.from === me)).flatMap(c => c.ids).sort().join(' ');
  useEffect(() => { if (me && answered) void acceptPeople(me, secret, answered.split(' ')); }, [me, secret, answered]);

  const wrote = new Set(answered.split(' '));
  return {
    known: read?.of === me, // the list is read. Before that nobody looks like a stranger.
    pinned: people.pinned,
    isStranger: ({ id, ids, messages }: Pick<Conversation, 'id' | 'ids' | 'messages'>) => id !== me && !wrote.has(id) && !isRoomWelcome(people, ids, messages.map(m => m.from)),
    isHidden: (ids: string[]) => isHidden(people, ids),
    isPinned: (ids: string[]) => ids.some(id => people.pinned.includes(id)),
    isTrusted: (person: string) => person === me || wrote.has(person) || isTrusted(people, person),
    accept: useCallback((ids: string[]) => acceptPeople(me, secret, ids), [me, secret]),
    pin: useCallback((ids: string[], on: boolean) => pinRoom(me, secret, ids, on), [me, secret]),
    hide: useCallback((ids: string[]) => hideRoom(me, secret, ids), [me, secret]),
    showHidden: useCallback(() => showHiddenRooms(me, secret), [me, secret]),
  };
}
