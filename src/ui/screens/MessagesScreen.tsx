import { useState } from 'react';
import { IconArrowLeft, IconChevronRight, IconMail, IconPin, IconPinnedOff, IconUserQuestion } from '@tabler/icons-react';
import { useConversations } from '../messages/hooks';
import { MessageRelaysBox } from '../messages/MessageRelaysBox';
import { PhoneBox } from '../messages/PhoneBox';
import { useDmPeople } from '../messages/people';
import { useNav } from '../context/NavContext';
import { useProfile, useBlocks } from '../feed/hooks';
import { encodePubkey, truncateNpub } from '../../core/keys';
import { previewOf } from '../../core/dm/shared';
import { exactTime, relativeTime } from '../../core/time';

function ConversationRow({ peerPubkey, preview, timestamp, pinned, onPin }: { peerPubkey: string; preview: string; timestamp: number; pinned?: boolean; onPin?: () => void }) {
  const { push } = useNav();
  const profile = useProfile(peerPubkey);
  const display = profile?.displayName ?? profile?.name ?? truncateNpub(encodePubkey(peerPubkey));
  const hue = parseInt(peerPubkey.slice(0, 4), 16) % 360;

  return (
    <div className="group relative border-b border-zinc-100 dark:border-zinc-800">
    <button
      onClick={() => push({ view: 'conversation', peerPubkey })}
      className="w-full flex items-center gap-3 px-4 py-3 hover:bg-zinc-50 dark:hover:bg-zinc-900/50 transition-colors text-left"
    >
      <div
        className="w-10 h-10 rounded-full flex items-center justify-center text-xs font-medium text-white shrink-0"
        style={{ backgroundColor: `hsl(${hue} 60% 45%)` }}
      >
        {display.slice(0, 2).toUpperCase()}
      </div>
      <div className="flex-1 min-w-0">
        <div className="flex items-center justify-between gap-2">
          <span className="text-sm font-medium truncate">{display}</span>
          <span title={exactTime(timestamp)} className="text-xs text-zinc-400 shrink-0">{relativeTime(timestamp)}</span>
        </div>
        <p className="private text-xs text-zinc-400 truncate mt-0.5 pr-6">{preview}</p>
      </div>
    </button>
    {onPin && (
      <button type="button" onClick={onPin} aria-label={pinned ? 'Unpin' : 'Pin to the top'} title={pinned ? 'Unpin' : 'Pin to the top'}
        className={`absolute right-3 bottom-2.5 p-0.5 rounded text-zinc-400 hover:text-accent transition-opacity ${pinned ? '' : 'opacity-0 group-hover:opacity-100 focus:opacity-100'}`}>
        {pinned ? <><IconPin size={14} className="text-accent group-hover:hidden" /><IconPinnedOff size={14} className="hidden group-hover:block" /></> : <IconPin size={14} />}
      </button>
    )}
    </div>
  );
}

export function MessagesScreen() {
  const blocks = useBlocks();
  const conversations = useConversations().filter(c => !blocks.has(c.peerPubkey));
  const { pinned, isStranger, pin } = useDmPeople(conversations);
  const [asking, setAsking] = useState(false); // the list of those who wait to be let in
  const requests = conversations.filter(c => isStranger(c.peerPubkey));
  const known = conversations.filter(c => !requests.includes(c));
  const shown = [...pinned.flatMap(p => known.filter(c => c.peerPubkey === p)), ...known.filter(c => !pinned.includes(c.peerPubkey))];

  if (conversations.length === 0) {
    return (
      <div className="flex flex-col h-full overflow-y-auto">
        <MessageRelaysBox />
        <PhoneBox />
        <div className="flex flex-1 flex-col items-center justify-center gap-2 px-8 py-6 text-center text-zinc-400">
          <IconMail size={32} strokeWidth={1.5} />
          <p className="text-sm">No messages yet</p>
          <p className="text-xs">To write to someone, open their profile and press DM</p>
        </div>
      </div>
    );
  }

  const row = (conv: (typeof conversations)[number], canPin: boolean) => (
    <ConversationRow
      key={conv.peerPubkey}
      peerPubkey={conv.peerPubkey}
      preview={previewOf(conv.lastMessage?.content ?? '')}
      timestamp={conv.lastMessage?.timestamp ?? 0}
      {...(canPin ? { pinned: pinned.includes(conv.peerPubkey), onPin: () => void pin(conv.peerPubkey, !pinned.includes(conv.peerPubkey)) } : {})}
    />
  );

  if (asking && requests.length > 0) {
    return (
      <div className="flex flex-col h-full overflow-y-auto">
        <button onClick={() => setAsking(false)} className="flex items-center gap-2 px-4 py-3 text-sm font-medium border-b border-zinc-100 dark:border-zinc-800 text-left">
          <IconArrowLeft size={15} className="text-zinc-400" /> Message requests
        </button>
        <p className="px-4 py-2 text-xs text-zinc-400 border-b border-zinc-100 dark:border-zinc-800">
          From people you do not follow and never wrote to. They are not told that you read them. When you answer or press <strong>Accept</strong>, they move to your messages.
        </p>
        {requests.map(conv => row(conv, false))}
      </div>
    );
  }

  return (
    <div className="flex flex-col h-full overflow-y-auto">
      <MessageRelaysBox />
      <PhoneBox />
      {requests.length > 0 && (
        <button onClick={() => setAsking(true)} className="flex items-center gap-3 px-4 py-3 border-b border-zinc-100 dark:border-zinc-800 hover:bg-zinc-50 dark:hover:bg-zinc-900/50 transition-colors text-left">
          <IconUserQuestion size={18} className="text-zinc-400 shrink-0" />
          <span className="flex-1 text-sm">Message requests</span>
          <span className="text-xs text-zinc-400 tabular-nums">{requests.length}</span>
          <IconChevronRight size={14} className="text-zinc-400 shrink-0" />
        </button>
      )}
      {shown.map(conv => row(conv, true))}
    </div>
  );
}
