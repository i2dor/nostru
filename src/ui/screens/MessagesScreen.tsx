import { useMemo, useState } from 'react';
import { IconArrowLeft, IconChevronRight, IconMail, IconNotes, IconPencilPlus, IconPin, IconPinnedOff, IconUserQuestion, IconUsers } from '@tabler/icons-react';
import { useConversations } from '../messages/hooks';
import { MessageRelaysBox } from '../messages/MessageRelaysBox';
import { PhoneBox } from '../messages/PhoneBox';
import { useDmPeople } from '../messages/people';
import { useNav } from '../context/NavContext';
import { useAccount } from '../context/AccountContext';
import { useBlocks } from '../feed/hooks';
import { useNames } from '../messages/names';
import { AskBox } from '../messages/AskBox';
import { useGroupLinks } from '../messages/groups';
import { isAsking } from '../../core/store/groupLinks';
import { withoutBlocked } from '../../core/dm/rooms';
import type { Conversation } from '../../core/dm/types';
import { previewOf } from '../../core/dm/shared';
import { exactTime, relativeTime } from '../../core/time';

function ConversationRow({ room, me, pinned, onPin }: { room: Conversation; me: string; pinned?: boolean; onPin?: () => void }) {
  const { push } = useNav();
  const nameOf = useNames(room.people);
  const { people, lastMessage: last } = room;
  const inGroup = people.length > 1;
  const toMyself = room.id === me;
  const display = toMyself ? 'Notes to yourself' : room.subject && inGroup ? room.subject : people.map(nameOf).join(', ');
  const hue = parseInt(people[0].slice(0, 4), 16) % 360;
  const timestamp = last?.timestamp ?? 0;
  const preview = last ? `${inGroup ? `${last.from === me ? 'You' : nameOf(last.from)}: ` : ''}${previewOf(last)}` : '';

  return (
    <div className="group relative border-b border-zinc-100 dark:border-zinc-800">
    <button
      onClick={() => push({ view: 'conversation', people, room: inGroup ? { id: room.id, group: room.group } : undefined })}
      className="w-full flex items-center gap-3 px-4 py-3 hover:bg-zinc-50 dark:hover:bg-zinc-900/50 transition-colors text-left"
    >
      <div
        className="w-10 h-10 rounded-full flex items-center justify-center text-xs font-medium text-white shrink-0"
        style={{ backgroundColor: `hsl(${hue} 60% 45%)` }}
      >
        {toMyself ? <IconNotes size={17} /> : inGroup ? <IconUsers size={17} /> : display.slice(0, 2).toUpperCase()}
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
  const { session } = useAccount();
  const me = session.status === 'unlocked' ? session.account.pubkey : '';
  const { push } = useNav();
  const all = useConversations();
  const found = useMemo(() => withoutBlocked(all, blocks), [all, blocks]);
  const { pinned, isPinned, isStranger, isHidden, showHidden, pin } = useDmPeople(found);
  const { given, asks, no } = useGroupLinks(found);
  const open = found.filter(c => !isHidden(c.ids));
  const hidden = found.length - open.length;
  // Who only asked to be let into a group stands above, and has no conversation yet
  const conversations = open.filter(c => c.people.length > 1 || !c.messages.every(m => isAsking(given, m, me)));
  const [asking, setAsking] = useState(false); // the list of those who wait to be let in
  const requests = conversations.filter(isStranger);
  const known = conversations.filter(c => !requests.includes(c));
  const shown = [...pinned.flatMap(p => known.filter(c => c.ids.includes(p))), ...known.filter(c => !isPinned(c.ids))];

  const write = (
    <button type="button" onClick={() => push({ view: 'write-to' })} className="flex items-center gap-1.5 px-3 py-1.5 text-xs rounded-lg bg-accent text-white hover:bg-accent/90 font-medium">
      <IconPencilPlus size={14} /> New message
    </button>
  );
  const unhide = hidden > 0 && (
    <button type="button" onClick={() => void showHidden()} className="px-4 py-3 text-left text-xs text-zinc-400 hover:text-accent">
      {hidden === 1 ? 'One group is hidden.' : `${hidden} groups are hidden.`} Show again
    </button>
  );

  if (conversations.length === 0) {
    return (
      <div className="flex flex-col h-full overflow-y-auto">
        <MessageRelaysBox />
        <PhoneBox />
        <div className="flex flex-1 flex-col items-center justify-center gap-2 px-8 py-6 text-center text-zinc-400">
          <IconMail size={32} strokeWidth={1.5} />
          <p className="text-sm">No messages yet</p>
          <p className="text-xs pb-1">Write to one person, to a group, or notes to yourself</p>
          {write}
          {unhide}
        </div>
      </div>
    );
  }

  const row = (room: Conversation, canPin: boolean) => (
    <ConversationRow key={room.id} room={room} me={me}
      {...(canPin ? { pinned: isPinned(room.ids), onPin: () => void pin(room.ids, !isPinned(room.ids)) } : {})} />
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
      <div className="flex justify-end px-4 py-2 border-b border-zinc-100 dark:border-zinc-800">{write}</div>
      {asks.map(ask => <AskBox key={ask.message.id} ask={ask} named onNo={() => void no(ask.message.id)} />)}
      {requests.length > 0 && (
        <button onClick={() => setAsking(true)} className="flex items-center gap-3 px-4 py-3 border-b border-zinc-100 dark:border-zinc-800 hover:bg-zinc-50 dark:hover:bg-zinc-900/50 transition-colors text-left">
          <IconUserQuestion size={18} className="text-zinc-400 shrink-0" />
          <span className="flex-1 text-sm">Message requests</span>
          <span className="text-xs text-zinc-400 tabular-nums">{requests.length}</span>
          <IconChevronRight size={14} className="text-zinc-400 shrink-0" />
        </button>
      )}
      {shown.map(room => row(room, true))}
      {unhide}
    </div>
  );
}
