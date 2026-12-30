import { useCallback, useEffect, useState } from 'react';
import { bytesToHex } from '../../core/keys';
import { acceptPeople, dmPeopleKey, getDmPeople, isTrusted, isWelcome, keepFollows, pinPerson, type DmPeople } from '../../core/store/dmPeople';
import type { Conversation } from '../../core/dm/types';
import { useAccount } from '../context/AccountContext';
import { useFollows } from '../feed/hooks';

const NOBODY_YET: DmPeople = { follows: null, accepted: [], pinned: [] };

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
  const answered = conversations.filter(c => c.messages.some(m => m.from === me)).map(c => c.peerPubkey).sort().join();
  useEffect(() => { if (me && answered) void acceptPeople(me, secret, answered.split(',')); }, [me, secret, answered]);

  const wrote = new Set(answered.split(','));
  return {
    pinned: people.pinned,
    isStranger: (person: string) => person !== me && !wrote.has(person) && !isWelcome(people, person),
    isTrusted: (person: string) => person === me || wrote.has(person) || isTrusted(people, person),
    accept: useCallback((person: string) => acceptPeople(me, secret, [person]), [me, secret]),
    pin: useCallback((person: string, on: boolean) => pinPerson(me, secret, person, on), [me, secret]),
  };
}
