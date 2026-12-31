import { useCallback, useEffect, useState } from 'react';
import { useNDK } from '../../core/ndk';
import { follow, unfollow } from '../../core/events/follows';
import { runListAction } from '../../core/events/listAction';
import { clearNoFollowsYet, hasNoFollowsYet } from '../../core/store/newAccount';
import { useListActionConfirm } from '../context/ListActionContext';
import { useFollows } from './hooks';

export interface Following {
  isFollowing: boolean | null; // null: not known yet
  follows: string[] | null;    // everyone the user follows
  busy: boolean;
  uncertain: boolean;          // too few relays answered to know
  error: string;
  toggle: () => Promise<void>;
  retry: () => void;
}

// Whether the user follows someone, and the button for it
export function useFollowing(me: string | null, pubkey: string): Following {
  const { ndk } = useNDK();
  const confirm = useListActionConfirm();
  const { list, uncertain, retry } = useFollows(me);
  const [isFollowing, setIsFollowing] = useState<boolean | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (list !== null) setIsFollowing(list.includes(pubkey));
  }, [list, pubkey]);

  const toggle = useCallback(async () => {
    if (!ndk || isFollowing === null || busy) return;
    const wanted = !isFollowing;
    setError('');
    setIsFollowing(wanted);
    setBusy(true);
    try {
      if (wanted) {
        await runListAction({
          publish: async (force) => {
            const fresh = !!me && await hasNoFollowsYet(me);
            await follow(ndk, pubkey, { force: force || fresh, isNew: fresh });
            if (fresh) await clearNoFollowsYet(me);
          },
          confirm,
          revert: () => setIsFollowing(false),
          onError: (msg) => { setIsFollowing(false); setError(msg); },
        });
      } else {
        try {
          await unfollow(ndk, pubkey);
        } catch {
          setIsFollowing(true);
          setError('Could not update follow list');
        }
      }
    } finally {
      setBusy(false);
    }
  }, [ndk, isFollowing, busy, me, pubkey, confirm]);

  return { isFollowing, follows: list, busy, uncertain, error, toggle, retry };
}
