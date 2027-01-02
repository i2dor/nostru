import { useSyncExternalStore } from 'react';
import { useNDK } from '../../core/ndk';
import { COPIES, COPY_KIND, shareMessages, whenDone } from '../../core/dm/share';
import { draftRelays, forgetCopies } from '../../core/drafts/relays';
import { dmPeopleKey } from '../../core/store/dmPeople';
import { dmRoomsKey } from '../../core/store/dmRooms';
import { groupLinksKey } from '../../core/store/groupLinks';
import { changeSharedMessages, getSharedMessages, sharedMessagesKey } from '../../core/store/sharedMessages';
import { useAccount } from '../context/AccountContext';
import { newTrouble, useCopies, useStored } from '../sync/useCopies';
import { SharingBox } from '../sync/SharingBox';

const trouble = newTrouble();
const useShared = (pubkey: string) => useStored([sharedMessagesKey(pubkey)], async () => {
  const { on, held } = await getSharedMessages(pubkey).then(state => ({ on: state.on, held: state.same }));
  return { on, copies: Object.values(held).filter(Boolean).length };
}, { on: false, copies: 0 });

// Keeps what the user did with their messages the same on all their computers. Shows nothing.
export function ShareMessages({ pubkey }: { pubkey: string }) {
  useCopies({
    on: useShared(pubkey).on, pubkey, trouble, keys: [dmRoomsKey(pubkey), dmPeopleKey(pubkey), groupLinksKey(pubkey)],
    settle: 10_000, settleSlow: 5 * 60_000, // a relay need not see each message that is read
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
  const { on, copies } = useShared(pubkey);
  const forget = async () => {
    if (!ndk) throw new Error('Nostru is not connected yet. Try again in a moment.');
    const relays = await draftRelays(ndk, pubkey);
    await whenDone(async () => {
      await forgetCopies(ndk, COPIES.map(d => `${COPY_KIND}:${pubkey}:${d}`), relays);
      await changeSharedMessages(pubkey, { seen: {}, at: {}, same: {} });
    });
  };
  return (
    <SharingBox on={on} label="Same messages on all your computers" trouble={useSyncExternalStore(trouble.listen, trouble.now)} status="Your relays have everything up to a moment ago."
      copies={copies} turn={to => changeSharedMessages(pubkey, { on: to })} forget={forget} className={className}>
      What you read, pin, archive or delete, and your links to groups. Encrypted copies go to your relays. Only your account opens them, and relays see when they change. Do this on each computer.
    </SharingBox>
  );
}
