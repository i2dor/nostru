import { useMemo, useState, type ReactNode } from 'react';
import { IconArchive, IconArchiveOff, IconArrowLeft, IconChevronRight, IconMail, IconNotes, IconPencilPlus, IconPin, IconPinnedOff, IconTrash, IconUserQuestion, IconUsers } from '@tabler/icons-react';
import { useConversations } from '../messages/hooks';
import { Box, Button, Count, FIELD, Label, ROW, ROW_BUTTON } from '../components/parts';
import { MessageRelaysBox } from '../messages/MessageRelaysBox';
import { PhoneBox } from '../messages/PhoneBox';
import { useDmPeople } from '../messages/people';
import { useRoomActions } from '../messages/rooms';
import { useNav } from '../context/NavContext';
import { useAccount } from '../context/AccountContext';
import { useBlocks } from '../feed/hooks';
import { useNames } from '../messages/names';
import { AskBox } from '../messages/AskBox';
import { MessagesEverywhere, useMessagesShared } from '../messages/ShareMessages';
import { useGroupLinks } from '../messages/groups';
import { isAsking } from '../../core/store/groupLinks';
import { findRooms, inOrder, snippetOf, type RoomSort } from '../../core/dm/find';
import { withoutBlocked } from '../../core/dm/rooms';
import { encodePubkey } from '../../core/keys';
import type { Conversation, TalkMessage } from '../../core/dm/types';
import { previewOf } from '../../core/dm/shared';
import { exactTime, relativeTime } from '../../core/time';

const SORTS: readonly (readonly [RoomSort, string])[] = [['new', 'Newest first'], ['old', 'Oldest first'], ['unread', 'Unread first'], ['name', 'By name']];

type NameOf = (pubkey: string) => string;
const nameOfRoom = ({ id, people, subject }: Conversation, me: string, nameOf: NameOf) =>
  (id === me ? 'Notes to yourself' : subject && people.length > 1 ? subject : people.map(nameOf).join(', '));

interface RowProps {
  room: Conversation;
  me: string;
  nameOf: NameOf;
  unread?: number;
  found?: { message?: TalkMessage; text: string }; // what a search looked for
  label?: string;       // where it is, when a search found it elsewhere
  pinned?: boolean;
  onPin?: () => void;
  archived?: boolean;
  onArchive?: () => void;
  onDelete?: () => Promise<void>;
  stranger?: boolean;
}

const ICON = 'rounded p-0.5 text-zinc-400 transition-opacity';
const ON_HOVER = 'opacity-0 focus:opacity-100 group-hover:opacity-100 group-focus-within:opacity-100';

function ConversationRow({ room, me, nameOf, unread = 0, found, label, pinned, onPin, archived, onArchive, onDelete, stranger }: RowProps) {
  const { push } = useNav();
  const [asking, setAsking] = useState(false); // whether to delete it
  const { people, lastMessage } = room;
  const last = found?.message ?? lastMessage;
  const inGroup = people.length > 1;
  const toMyself = room.id === me;
  const display = nameOfRoom(room, me, nameOf);
  const hue = parseInt(people[0].slice(0, 4), 16) % 360;
  const timestamp = last?.timestamp ?? 0;
  const words = last ? found?.message ? snippetOf(last, found.text) : previewOf(last) : '';
  const preview = last ? `${inGroup || (found?.message && last.from === me) ? `${last.from === me ? 'You' : nameOf(last.from)}: ` : ''}${words}` : '';
  const actions = !!(onPin || onArchive || onDelete);

  return (
    <div className="group relative">
    <button
      type="button"
      onClick={() => push({ view: 'conversation', people, room: inGroup ? { id: room.id, group: room.group } : undefined, find: found?.message?.id })}
      className={`${ROW_BUTTON} flex items-center gap-3`}
    >
      <div
        className="w-10 h-10 rounded-full flex items-center justify-center text-xs font-medium text-white shrink-0"
        style={{ backgroundColor: `hsl(${hue} 60% 45%)` }}
      >
        {toMyself ? <IconNotes size={17} /> : inGroup ? <IconUsers size={17} /> : display.slice(0, 2).toUpperCase()}
      </div>
      <div className="flex-1 min-w-0">
        <div className="flex items-center justify-between gap-2">
          <span className={`flex min-w-0 items-center gap-1.5 text-sm ${unread ? 'font-semibold' : 'font-medium'}`}>
            <span className="truncate">{display}</span>
            {unread > 0 && <span title={unread === 1 ? 'One message that you have not read' : `${unread} messages that you have not read`} className="shrink-0 rounded-full bg-accent px-1.5 text-[11px] font-medium leading-[18px] tabular-nums text-white">{unread}</span>}
            {label && <Label>{label}</Label>}
          </span>
          <span title={exactTime(timestamp)} className="text-xs text-zinc-400 shrink-0">{relativeTime(timestamp)}</span>
        </div>
        <p className={`private text-xs text-zinc-400 truncate mt-0.5 ${actions ? 'pr-6 group-focus-within:pr-16 group-hover:pr-16' : ''}`}>{preview}</p>
      </div>
    </button>
    {actions && !asking && (
      <div className="absolute right-2.5 bottom-2 flex gap-0.5">
        {onDelete && <button type="button" onClick={() => setAsking(true)} aria-label="Delete" title="Delete" className={`${ICON} ${ON_HOVER} hover:text-red-500`}><IconTrash size={14} /></button>}
        {onArchive && (
          <button type="button" onClick={onArchive} aria-label={archived ? 'Back to your messages' : 'Archive'} title={archived ? 'Back to your messages' : 'Archive, until something new comes'} className={`${ICON} ${ON_HOVER} hover:text-accent`}>
            {archived ? <IconArchiveOff size={14} /> : <IconArchive size={14} />}
          </button>
        )}
        {onPin && (
          <button type="button" onClick={onPin} aria-label={pinned ? 'Unpin' : 'Pin to the top'} title={pinned ? 'Unpin' : 'Pin to the top'} className={`${ICON} hover:text-accent ${pinned ? '' : ON_HOVER}`}>
            {pinned ? <><IconPin size={14} className="text-accent group-hover:hidden" /><IconPinnedOff size={14} className="hidden group-hover:block" /></> : <IconPin size={14} />}
          </button>
        )}
      </div>
    )}
    {asking && onDelete && (
      <AskDelete what="this conversation" onlyHere={stranger} who={inGroup ? 'The others keep their copies.' : `${display} keeps a copy of their own.`} old={room.messages.some(m => m.protocol === 'nip04' && m.from !== me)}
        onYes={onDelete} onNo={() => setAsking(false)} />
    )}
    </div>
  );
}

// old: some of it came in the old kind of messages. onlyHere: whoever wrote it does not learn of it.
function AskDelete({ what, who = '', old, onlyHere = false, onYes, onNo }: { what: string; who?: string; old: boolean; onlyHere?: boolean; onYes: () => Promise<void>; onNo: () => void }) {
  const [busy, setBusy] = useState(false);
  const everywhere = useMessagesShared();
  return (
    <div role="alertdialog" aria-label={`Delete ${what}?`} className={`${ROW} space-y-2 bg-zinc-50 text-xs text-zinc-500 dark:bg-zinc-900 dark:text-zinc-400`}>
      <p className="leading-relaxed">
        <strong className="font-semibold text-zinc-800 dark:text-zinc-100">Delete {what}?</strong> This cannot be undone. {onlyHere
          ? `It goes away on ${everywhere ? 'your computers' : 'this computer'}. The relays are not asked, so whoever wrote it is not told.`
          : `Nostru also asks your relays to delete it, and not every relay does. ${who}`}
        {old && !onlyHere && ' What came in the old kind of messages (NIP-04) stays on the relays, encrypted.'}
      </p>
      <div className="flex gap-2">
        <Button disabled={busy} onClick={() => { setBusy(true); void onYes().finally(() => setBusy(false)); }} className="!text-red-500 dark:!text-red-400">{busy ? 'Deleting...' : 'Delete'}</Button>
        <Button disabled={busy} onClick={onNo}>Cancel</Button>
      </div>
    </div>
  );
}

// A list that stands behind the messages, with the way back to them
function Behind({ title, about, onBack, children }: { title: string; about: ReactNode; onBack: () => void; children: ReactNode }) {
  return (
    <div className="flex flex-col h-full overflow-y-auto">
      <div className="shrink-0 border-b border-zinc-100 px-4 py-2 dark:border-zinc-800">
        <button type="button" onClick={onBack} title="Back to your messages" className="flex items-center gap-2 text-left text-sm font-medium hover:text-accent">
          <IconArrowLeft size={15} className="text-zinc-400" /> {title}
        </button>
        <p className="mt-0.5 text-xs text-zinc-400">{about}</p>
      </div>
      {children}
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
  const [behind, setBehind] = useState<'asks' | 'archive' | null>(null); // those who wait to be let in, or what was put away
  const [text, setText] = useState('');
  const [emptying, setEmptying] = useState(false); // whether to delete all requests
  const [notice, setNotice] = useState('');
  const everywhere = useMessagesShared();
  const { sort, setSort, unreadOf, isArchived, archive, erase } = useRoomActions();
  const nameOf = useNames(useMemo(() => [...new Set(found.flatMap(c => c.people))], [found]));
  const requests = conversations.filter(isStranger);
  const known = conversations.filter(c => !requests.includes(c));
  const archived = known.filter(isArchived);
  const listed = inOrder(known.filter(c => !archived.includes(c)), sort, unreadOf, c => nameOfRoom(c, me, nameOf));
  const shown = [...pinned.flatMap(p => listed.filter(c => c.ids.includes(p))), ...listed.filter(c => !isPinned(c.ids))];
  const results = findRooms(conversations, text, c => [nameOfRoom(c, me, nameOf), ...c.people.map(nameOf), ...(/npub1/i.test(text) ? c.people.map(encodePubkey) : [])].join(' '));

  const remove = async (rooms: Conversation[], onlyHere: boolean) => {
    setNotice('');
    try {
      setNotice(await erase(rooms, onlyHere));
    } catch {
      setNotice('Nostru could not delete it. Try again in a moment.');
    }
  };
  const said = notice && <p role="status" className="mx-4 mt-3 text-xs text-amber-600 dark:text-amber-400">{notice}</p>;

  const write = (
    <Button look="main" onClick={() => push({ view: 'write-to' })}><IconPencilPlus size={14} /> New message</Button>
  );
  const unhide = hidden > 0 && (
    <button type="button" onClick={() => void showHidden()} className="px-3 pb-3 text-left text-xs text-zinc-400 hover:text-accent">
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
        <MessagesEverywhere className="m-3" />
      </div>
    );
  }

  const row = (room: Conversation, more: Partial<RowProps> = {}) => {
    const stranger = requests.includes(room);
    const away = archived.includes(room);
    return (
      <ConversationRow key={room.id} room={room} me={me} nameOf={nameOf} unread={unreadOf(room)}
        {...(stranger || away ? {} : { pinned: isPinned(room.ids), onPin: () => void pin(room.ids, !isPinned(room.ids)) })}
        {...(room.id === me ? {} : { stranger, onDelete: () => remove([room], stranger) })}
        {...(stranger || room.id === me ? {} : { archived: away, onArchive: () => void (away ? archive(room, false) : archive(room, true).then(() => pin(room.ids, false))) })}
        {...more} />
    );
  };

  if (behind === 'asks' && requests.length > 0) {
    return (
      <Behind title="Message requests" onBack={() => { setBehind(null); setEmptying(false); }}
        about={<>From people you do not follow and never wrote to. They are not told that you read them. When you answer or press <strong>Accept</strong>, they move to your messages.</>}>
        {said}
        <Box className="m-3 shrink-0" title={requests.length === 1 ? 'One request' : `${requests.length} requests`} side={!emptying && <Button onClick={() => setEmptying(true)}><IconTrash size={14} /> Delete all</Button>}>
          {emptying && (
            <AskDelete what={requests.length === 1 ? 'this request' : `all ${requests.length} requests`} onlyHere old={requests.some(c => c.messages.some(m => m.protocol === 'nip04'))}
              onYes={async () => { await remove(requests, true); setEmptying(false); }} onNo={() => setEmptying(false)} />
          )}
          {requests.map(room => row(room))}
        </Box>
      </Behind>
    );
  }

  if (behind === 'archive' && archived.length > 0) {
    return (
      <Behind title="Archived" onBack={() => setBehind(null)} about={`Put away${everywhere ? '' : ' on this computer'}. When something new is written in one of them, it comes back to your messages.`}>
        {said}
        <Box className="m-3 shrink-0">{archived.map(room => row(room))}</Box>
      </Behind>
    );
  }

  const searching = text.trim() !== '';
  return (
    <div className="flex flex-col h-full overflow-y-auto">
      <MessageRelaysBox />
      <PhoneBox />
      {asks.map(ask => <AskBox key={ask.message.id} ask={ask} named onNo={() => void no(ask.message.id)} />)}
      <div className="mx-3 mt-3 flex shrink-0 gap-2">
        <input type="search" value={text} onChange={e => setText(e.target.value)} placeholder="Find in messages..." aria-label="Find in messages" className={`${FIELD} min-w-0 flex-1`} />
        <select value={sort} onChange={e => void setSort(e.target.value as RoomSort)} aria-label="Order" title="Order" className={`${FIELD} !w-auto shrink-0 text-xs`}>
          {SORTS.map(([id, name]) => <option key={id} value={id}>{name}</option>)}
        </select>
      </div>
      {said}
      {searching ? (
        <Box className="m-3 shrink-0" title={results.length === 0 ? 'Nothing found' : results.length === 1 ? 'Found in one conversation' : `Found in ${results.length} conversations`}>
          {results.length === 0 && <p className={`${ROW} text-xs text-zinc-400`}>Nostru looks through the names and the messages that are open on this computer.</p>}
          {results.map(({ room, message }) => row(room, { found: { message, text }, label: requests.includes(room) ? 'Request' : archived.includes(room) ? 'Archived' : undefined }))}
        </Box>
      ) : (
        <Box className="m-3 shrink-0" title="Conversations" side={write}>
          {requests.length > 0 && <Lead icon={<IconUserQuestion size={18} />} name="Message requests" n={requests.length} onClick={() => setBehind('asks')} />}
          {archived.length > 0 && <Lead icon={<IconArchive size={18} />} name="Archived" n={archived.length} onClick={() => setBehind('archive')} />}
          {shown.map(room => row(room))}
        </Box>
      )}
      {unhide}
      {!searching && <MessagesEverywhere className="mx-3 mb-3" />}
    </div>
  );
}

// A line that leads to a list behind this one
function Lead({ icon, name, n, onClick }: { icon: ReactNode; name: string; n: number; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} className={`${ROW_BUTTON} flex items-center gap-3`}>
      <span className="mx-[11px] shrink-0 text-zinc-400">{icon}</span>
      <span className="flex flex-1 items-center gap-2 text-sm">{name} <Count n={n} /></span>
      <IconChevronRight size={14} className="shrink-0 text-zinc-400" />
    </button>
  );
}
