import { useSyncExternalStore } from 'react';
import { useNDK } from '../../core/ndk';
import { COPIES, COPY_KIND, shareMessages, whenDone } from '../../core/dm/share';
import { forgetCopies, relaysWithCopies } from '../../core/drafts/relays';
import { dmPeopleKey } from '../../core/store/dmPeople';
import { dmRoomsKey } from '../../core/store/dmRooms';
import { groupLinksKey } from '../../core/store/groupLinks';
import { changeSharedMessages, getSharedMessages, sharedMessagesKey } from '../../core/store/sharedMessages';
import { useAccount } from '../context/AccountContext';
import { newTrouble, useCopies, useStored } from '../sync/useCopies';
import { SharingBox } from '../sync/SharingBox';

const trouble = newTrouble();
const useShared = (pubkey: string) => useStored([sharedMessagesKey(pubkey)], async () => {
  const { on, same, left = 0 } = await getSharedMessages(pubkey);
  return { on, left, copies: Object.values(same).filter(Boolean).length };
}, { on: false, left: 0, copies: 0 });

// Keeps what the user did with their messages the same on all their computers. Shows nothing.
export function ShareMessages({ pubkey }: { pubkey: string }) {
  useCopies({
    on: useShared(pubkey).on, pubkey, trouble, keys: [dmRoomsKey(pubkey), dmPeopleKey(pubkey), groupLinksKey(pubkey)],
    settle: 90_000, settleSlow: 5 * 60_000, loose: 60_000, // nobody can tell from the time of a copy which message was read just now
    filter: { kinds: [COPY_KIND as number], authors: [pubkey], '#d': COPIES },
    run: (secret, events, line) => shareMessages(pubkey, secret, events, line),
  });
  return null;
}

const usePubkey = () => { const { session } = useAccount(); return session.status === 'unlocked' ? session.account.pubkey : ''; };
export const useMessagesShared = (): boolean => useShared(usePubkey()).on;

export function MessagesEverywhere({ className }: { className?: string }) {
  const { ndk } = useNDK();
  const pubkey = usePubkey();
  const { on, left, copies } = useShared(pubkey);
  const forget = async () => {
    if (!ndk) throw new Error('Nostru is not connected yet. Try again in a moment.');
    return whenDone(async () => {
      const silent = await forgetCopies(ndk, COPIES.map(d => `${COPY_KIND}:${pubkey}:${d}`), await relaysWithCopies(ndk, pubkey, (await getSharedMessages(pubkey)).relays));
      await changeSharedMessages(pubkey, { seen: {}, at: {}, same: {}, relays: undefined, full: undefined, left: 0 });
      return silent;
    });
  };
  return (
    <SharingBox on={on} label="Same messages on all your computers" trouble={useSyncExternalStore(trouble.listen, trouble.now)} status={left ? `Your relays have the newest of it. ${left.toLocaleString()} older ${left === 1 ? 'entry has' : 'entries have'} no room there, and a new computer does not learn ${left === 1 ? 'it' : 'them'}.` : 'Your relays have everything up to a few minutes ago.'}
      copies={copies} turn={to => changeSharedMessages(pubkey, { on: to })} forget={forget} className={className}>
      What you read, pin, archive or delete, and your links to groups. Encrypted copies go to your relays. Only your account opens them, but others can see when they change. Do this on each computer.
    </SharingBox>
  );
}
