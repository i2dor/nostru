import { useState } from 'react';
import { IconUsersPlus } from '@tabler/icons-react';
import { encodePubkey, truncateNpub } from '../../core/keys';
import type { GroupLink } from '../../core/dm/groups';
import { LINK_DAYS } from '../../core/store/groupLinks';
import { useAccount } from '../context/AccountContext';
import { useAskToJoin } from './groups';
import { useConversations } from './hooks';
import { MessageRelaysBox } from './MessageRelaysBox';
import { useNames } from './names';

// A link to somebody's private group. Nothing goes out before the user asks.
export function GroupInvite({ link }: { link: GroupLink }) {
  const { session } = useAccount();
  const me = session.status === 'unlocked' ? session.account.pubkey : '';
  const nameOf = useNames([link.host]);
  const rooms = useConversations();
  const ask = useAskToJoin();
  const [state, setState] = useState<'' | 'sending' | 'sent'>('');
  const [error, setError] = useState('');
  const asked = state === 'sent' || rooms.some(room => room.id === link.host && room.messages.some(m => m.from === me && m.join === link.token));
  const send = async () => {
    setState('sending');
    setError('');
    try {
      await ask(link);
      setState('sent');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'It could not be sent.');
      setState('');
    }
  };
  return (
    <div className="space-y-2 rounded-xl border border-zinc-200 px-3 py-2.5 text-xs text-zinc-500 dark:border-zinc-700 dark:text-zinc-400">
      <p className="flex items-center gap-2 text-sm font-medium text-zinc-900 dark:text-zinc-100">
        <IconUsersPlus size={16} className="shrink-0 text-accent" />
        <span className="min-w-0 break-words">{link.host === me ? 'A link to your own group' : `${nameOf(link.host)} invites you to a private group`}</span>
      </p>
      {link.host === me ? <p>Whoever has it can ask to join for {LINK_DAYS} days. You let them in or not.</p> : asked ? (
        <p>You asked to join. When {nameOf(link.host)} lets you in, the group stands in your <strong>Messages</strong>.</p>
      ) : (
        <>
          <p className="font-mono">{truncateNpub(encodePubkey(link.host))}</p>
          <p>{nameOf(link.host)} gets a private message from you and decides. Then you see who is in the group, they see you, and you read what is written from that moment on.</p>
          <MessageRelaysBox onlyWhenMissing />
          <button type="button" onClick={() => void send()} disabled={state === 'sending'} className="rounded-lg bg-accent px-3 py-1.5 font-medium text-white hover:bg-accent/90 disabled:opacity-50">
            {state === 'sending' ? 'Asking...' : 'Ask to join'}
          </button>
        </>
      )}
      {error && <p role="alert" className="text-red-500">{error}</p>}
    </div>
  );
}
