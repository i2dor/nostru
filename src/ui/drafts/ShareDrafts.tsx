import { useSyncExternalStore } from 'react';
import { useNDK } from '../../core/ndk';
import { DRAFT_CLOSED } from '../../core/drafts/open';
import { forgetCopies, relaysWithCopies } from '../../core/drafts/relays';
import { copiesOf, onlyHere, shareDrafts, whenDone } from '../../core/drafts/share';
import { DRAFT_KIND } from '../../core/drafts/wrap';
import { articlesKey } from '../../core/store/articles';
import { draftsKey } from '../../core/store/drafts';
import { scheduledKey } from '../../core/store/scheduled';
import { changeShared, getSharedDrafts, sharedDraftsKey } from '../../core/store/sharedDrafts';
import { uploadsKey } from '../../core/store/uploads';
import { useAccount } from '../context/AccountContext';
import { newTrouble, useCopies, useSecret, useStored } from '../sync/useCopies';

const trouble = newTrouble();
const keysOf = (pubkey: string) => [draftsKey(pubkey), articlesKey(pubkey), scheduledKey(pubkey), uploadsKey(pubkey)];
const useIsOn = (pubkey: string) => useStored([sharedDraftsKey(pubkey)], async () => (await getSharedDrafts(pubkey)).on, false);

// Keeps the drafts here and on the user's relays the same. Shows nothing.
export function ShareDrafts({ pubkey }: { pubkey: string }) {
  useCopies({
    on: useIsOn(pubkey), pubkey, trouble, keys: keysOf(pubkey), settle: 3000, settleSlow: 3000, hurry: DRAFT_CLOSED,
    filter: { kinds: [DRAFT_KIND as number], authors: [pubkey] },
    run: (secret, events, line) => shareDrafts(pubkey, secret, events, line),
  });
  return null;
}

// For the screen: whether it is on, and what is not on the relays yet
export function useSharedDrafts() {
  const { ndk } = useNDK();
  const { session } = useAccount();
  const pubkey = session.status === 'unlocked' ? session.account.pubkey : '';
  const secret = useSecret();
  const on = useIsOn(pubkey);
  const left = useStored([...keysOf(pubkey), sharedDraftsKey(pubkey)], async () => {
    const [here, copies] = await Promise.all([onlyHere(pubkey, secret), copiesOf(pubkey)]);
    return { ...here, copies: copies.length };
  }, { yet: [] as string[], large: [] as string[], copies: 0 });

  const turn = (to: boolean) => changeShared(pubkey, before => ({ ...before, on: to }));
  const forget = async () => {
    if (!ndk) throw new Error('Nostru is not connected yet. Try again in a moment.');
    return whenDone(async () => {
      const silent = await forgetCopies(ndk, await copiesOf(pubkey), await relaysWithCopies(ndk, pubkey, (await getSharedDrafts(pubkey)).relays));
      await changeShared(pubkey, before => ({ ...before, copies: {}, gone: [], relays: undefined, full: undefined }));
      return silent;
    });
  };
  return { on, trouble: useSyncExternalStore(trouble.listen, trouble.now), ...left, turn, forget };
}
