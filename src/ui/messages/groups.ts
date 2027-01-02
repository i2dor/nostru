import { useCallback, useEffect, useMemo, useState } from 'react';
import { bytesToHex } from '../../core/keys';
import { addedTags, joinTag, newSign, printOf, signTag, type GroupLink } from '../../core/dm/groups';
import { findMessageRelays, type PeerRelays } from '../../core/dm/relays';
import { MAX_GROUP } from '../../core/dm/rooms';
import type { Conversation } from '../../core/dm/types';
import { useNDK } from '../../core/ndk';
import { asksIn, getGroupLinks, giveLink, groupLinksKey, sayNo, stopLinks, type Ask, type GroupLinks } from '../../core/store/groupLinks';
import { useAccount } from '../context/AccountContext';
import { useSendDM, type Sent } from './hooks';

export const listed = (names: string[]) => (names.length > 1 ? `${names.slice(0, -1).join(', ')} and ${names.at(-1)}` : names[0] ?? '');

const NONE: GroupLinks = { links: [], no: [] };

// The links that the user gave away, and who asks with one
export function useGroupLinks(rooms: Conversation[]) {
  const { session } = useAccount();
  const me = session.status === 'unlocked' ? session.account.pubkey : '';
  const secret = session.status === 'unlocked' ? bytesToHex(session.privkey ?? session.clientKey) : '';
  const [given, setGiven] = useState(NONE);
  useEffect(() => {
    setGiven(NONE);
    if (!me) return;
    let gone = false;
    const load = () => { void getGroupLinks(me, secret).then(found => { if (!gone) setGiven(found); }); };
    const onStored = (c: Record<string, chrome.storage.StorageChange>) => { if (groupLinksKey(me) in c) load(); };
    load();
    chrome.storage.local.onChanged.addListener(onStored);
    return () => { gone = true; chrome.storage.local.onChanged.removeListener(onStored); };
  }, [me, secret]);
  const asks: Ask[] = useMemo(() => asksIn(rooms, given, me), [rooms, given, me]);
  return {
    given, asks,
    give: useCallback((ids: string[]) => giveLink(me, secret, ids), [me, secret]),
    stop: useCallback((ids: string[]) => stopLinks(me, secret, ids), [me, secret]),
    no: useCallback((messageId: string) => sayNo(me, secret, messageId), [me, secret]),
  };
}

const NO_ANSWER: PeerRelays = { list: 'uncertain', reads: [] };

export function useFindRelays() {
  const { ndk } = useNDK();
  return useCallback(async (people: string[]): Promise<Map<string, PeerRelays>> => {
    if (!ndk) throw new Error('Nostru is not connected yet. Try again in a moment.');
    return new Map(await Promise.all(people.map(async person => [person, await findMessageRelays(ndk, person).catch(() => NO_ANSWER)] as const)));
  }, [ndk]);
}

// Brings people into a group. Everyone in it gets a message that says so, the new ones too, and that message is where
// the group begins for them.
export function useAddToGroup(): (room: Conversation, who: string[], nameOf: (pubkey: string) => string) => Promise<Sent> {
  const { session } = useAccount();
  const sendDM = useSendDM();
  const findRelays = useFindRelays();
  const me = session.status === 'unlocked' ? session.account.pubkey : '';
  return useCallback(async (room, who, nameOf) => {
    const fresh = who.filter(person => person !== me && !room.people.includes(person));
    if (fresh.length === 0) throw new Error('They are in the group already.');
    const people = [...room.people, ...fresh];
    if (people.length > MAX_GROUP) throw new Error(`A group takes up to ${MAX_GROUP} people besides you.`);
    const relays = await findRelays(people);
    const without = fresh.filter(person => !Array.isArray(relays.get(person)?.list));
    if (without.length > 0) throw new Error(`Nostru found no relays where ${listed(without.map(nameOf))} ${without.length === 1 ? 'gets' : 'get'} private messages of the new kind (NIP-17). Nobody was added.`);
    const sign = room.group ?? newSign(printOf([...room.people, me]));
    return sendDM(people, {
      content: `I added ${listed(fresh.map(nameOf))} to this group.`,
      subject: room.subject || undefined, // the new ones do not know the name yet
      signs: [signTag(sign), ...addedTags(fresh)],
    }, 'nip17', relays);
  }, [me, sendDM, findRelays]);
}

export function useAskToJoin(): (link: GroupLink) => Promise<void> {
  const sendDM = useSendDM();
  const findRelays = useFindRelays();
  return useCallback(async ({ host, token }) => {
    const relays = await findRelays([host]);
    if (!Array.isArray(relays.get(host)?.list)) throw new Error('Nostru found no relays where this person gets private messages. Try again in a moment.');
    await sendDM([host], { content: 'I have the link to your private group, and would like to join.', signs: [joinTag(token)] }, 'nip17', relays);
  }, [sendDM, findRelays]);
}
