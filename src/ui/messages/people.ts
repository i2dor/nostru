import { useCallback, useEffect, useState } from 'react';
import { bytesToHex } from '../../core/keys';
import { acceptPeople, dmPeopleKey, getDmPeople, hideRoom, isHidden, isRoomWelcome, isTrusted, keepFollows, pinPerson, showHiddenRooms, type DmPeople } from '../../core/store/dmPeople';
import type { Conversation } from '../../core/dm/types';
import { useAccount } from '../context/AccountContext';
import { useFollows } from '../feed/hooks';

const NOBODY_YET: DmPeople = { follows: null, accepted: [], pinned: [], hidden: [] };

// Whose conversations are shown, whose are pinned, and who still waits to be let in
export function useDmPeople(conversations: Conversation[]) {
  const { session } = useAccount();
  const me = session.status === 'unlocked' ? session.account.pubkey : '';
  const secret = session.status === 'unlocked' ? bytesToHex(session.privkey ?? session.clientKey) : '';
  const [people, setPeople] = useState<DmPeople>(NOBODY_YET);
  const { list: follows } = useFollows(me || null);

  useEffect(() => {
    if (!me) return;
    let gone = false;
    const load = () => { void getDmPeople(me, secret).then(found => { if (!gone) setPeople(found); }); };
    const onStored = (c: Record<string, chrome.storage.StorageChange>) => { if (dmPeopleKey(me) in c) load(); };
    load();
    chrome.storage.local.onChanged.addListener(onStored);
    return () => { gone = true; chrome.storage.local.onChanged.removeListener(onStored); };
  }, [me, secret]);

  // The background asks this list before it says that a message came
  useEffect(() => { if (me && follows) void keepFollows(me, secret, follows); }, [me, secret, follows]);
  const answered = conversations.filter(c => c.messages.some(m => m.from === me)).map(c => c.id).sort().join(' ');
  useEffect(() => { if (me && answered) void acceptPeople(me, secret, answered.split(' ')); }, [me, secret, answered]);

  const wrote = new Set(answered.split(' '));
  return {
    pinned: people.pinned,
    isStranger: ({ id, messages }: Pick<Conversation, 'id' | 'messages'>) => id !== me && !wrote.has(id) && !isRoomWelcome(people, id, messages.map(m => m.from)),
    isHidden: (id: string) => isHidden(people, id),
    isTrusted: (person: string) => person === me || wrote.has(person) || isTrusted(people, person),
    accept: useCallback((id: string) => acceptPeople(me, secret, [id]), [me, secret]),
    pin: useCallback((id: string, on: boolean) => pinPerson(me, secret, id, on), [me, secret]),
    hide: useCallback((id: string) => hideRoom(me, secret, id), [me, secret]),
    showHidden: useCallback(() => showHiddenRooms(me, secret), [me, secret]),
  };
}
