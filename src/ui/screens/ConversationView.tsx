import { Fragment, useState, useRef, useEffect, useCallback, useMemo } from 'react';
import type { NDKEvent } from '@nostr-dev-kit/ndk';
import { IconArrowBackUp, IconChevronDown, IconFile, IconListCheck, IconPencil, IconSend, IconTypography, IconX } from '@tabler/icons-react';
import { useConversations, useKeptNotes, useRelaysOf, useSendDM, useSignEvent, type Sent } from '../messages/hooks';
import { MessageRelaysBox } from '../messages/MessageRelaysBox';
import { PhoneBox } from '../messages/PhoneBox';
import { useDmPeople } from '../messages/people';
import { useErase, useLasts, useReadHere } from '../messages/rooms';
import { DisappearPick } from '../messages/DisappearPick';
import { StatusLine } from '../status/Status';
import { useNames } from '../messages/names';
import { FileButton, FileTray, useFilesToSend } from '../messages/FilesToSend';
import { FormatBar, onFormatKey } from '../format/FormatBar';
import { atLeast } from '../../core/store/level';
import { useView } from '../context/GoContext';
import { ALL_NOTES, NOTE_FORMATS, continuesTasks, NotesBar, NotesList, type NoteFilter } from '../messages/NotesList';
import { WithExtras, putIn } from '../media/Extras';
import { findMediaServers, takesFiles, useMediaServers } from '../media/usePictures';
import { useNav, type RoomOf, type ToKeep } from '../context/NavContext';
import { useWrite } from '../context/QuoteContext';
import { addBlock } from '../../core/store/blocks';
import { Guard } from '../components/Guard';
import { beginsLink, followName, putName, suggestNames } from '../../core/dm/links';
import { notesOf } from '../../core/dm/notes';
import { VoiceButton } from '../messages/VoiceButton';
import { COLOURS } from '../messages/colours';
import { keepUnsent, unsentIn } from '../messages/unsent';
import { MessageBubble } from '../messages/MessageBubble';
import { Button, FIELD, ROW_BUTTON } from '../components/parts';
import { coloursOf } from '../../core/dm/colours';
import { QuotedPost } from '../components/QuotedPost';
import { previewOf } from '../../core/dm/shared';
import { quoteOf, withQuote } from '../../core/events/quote';
import { choosePath } from '../../core/dm/relays';
import { idsOfMessage, MAX_GROUP, newSince, roomId, roomWith, withoutBlocked } from '../../core/dm/rooms';
import { linkTo, newSign, signTag } from '../../core/dm/groups';
import { LINK_DAYS, linkOf } from '../../core/store/groupLinks';
import { AskBox } from '../messages/AskBox';
import { listed, useGroupLinks } from '../messages/groups';
import { uploadFile } from '../../core/dm/files';
import { MAX_SUBJECT, writeRumor, type Outgoing, type Rumor } from '../../core/dm/nip17';
import { ARCHIVED, keptText, PIN, rumorOf, type Note } from '../../core/dm/notes';
import { reminderAt } from '../../core/dm/reminders';
import { linesOf, toggleTasks, withoutEmptyTasks } from '../../core/dm/tasks';
import { kindOf } from '../../core/dm/kinds';
import { useAccount, useRemoteSession } from '../context/AccountContext';
import { useBlocks } from '../feed/hooks';
import { encodePubkey } from '../../core/keys';
import { useNDK } from '../../core/ndk';
import { exactTime } from '../../core/time';
import type { DmProtocol, SentFile, TalkMessage } from '../../core/dm/types';

const NO_MESSAGES: TalkMessage[] = [];
const NOBODY: string[] = [];

export function ConversationView({ people: first, room: place, post, subject: firstSubject = '', keep, find }: { people: string[]; room?: RoomOf; post?: NDKEvent; subject?: string; keep?: ToKeep; find?: string }) {
  const { session } = useAccount();
  const remote = useRemoteSession();
  const blocks = useBlocks();
  const all = useConversations();
  const conversations = useMemo(() => withoutBlocked(all, blocks), [all, blocks]);
  const { ndk } = useNDK();
  const sendDM = useSendDM();
  const sign = useSignEvent();
  const { push, pop } = useNav();
  const self = session.status === 'unlocked' ? session.account.pubkey : '';
  const room = place?.id ?? roomId(first);
  // A group can get more people while it is open, so once it is found it is known by its own id
  const [fresh] = useState(() => newSign()); // of a group that begins here
  const [stay, setStay] = useState(place?.id ?? null);
  const found = stay ? conversations.find(c => c.ids.includes(stay)) : roomWith(conversations, first) ?? conversations.find(c => c.group?.id === fresh.id);
  // When all that was in it went away, it stays the same conversation as long as it is open
  const [seen, setSeen] = useState(found);
  useEffect(() => { if (found) setSeen(found); }, [found]);
  const conversation = useMemo(() => found ?? (seen && { ...seen, messages: [], lastMessage: null }), [found, seen]);
  const { lasts, setLasts } = useLasts(conversation?.ids ?? (place ? [room] : idsOfMessage({ people: first, group: fresh })));
  const foundId = conversation?.id;
  useEffect(() => { if (foundId) setStay(foundId); }, [foundId]);
  const everyone = (conversation?.people ?? first).join();
  const people = useMemo(() => everyone.split(','), [everyone]);
  const [text, setText] = useState(() => keep?.content ?? unsentIn(self, room));
  useEffect(() => { if (!keep && self) keepUnsent(self, room, text); }, [keep, self, room, text]);
  const [kept, setKept] = useState(keep?.file ?? null); // a file from another conversation, which is on its server already
  const [attached, setAttached] = useState(post ?? null);
  const [answerTo, setAnswerTo] = useState<TalkMessage | null>(null);
  const [editing, setEditing] = useState<{ message: TalkMessage; before: string } | null>(null); // before: what stood in the box
  const erase = useErase();
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [missed, setMissed] = useState<{ people: string[]; rumor: Rumor }[]>([]); // messages that some did not get
  const [showPeople, setShowPeople] = useState(false);
  const [renaming, setRenaming] = useState(false);
  const [newSubject, setNewSubject] = useState(firstSubject.trim()); // goes out with the next message
  const files = useFilesToSend();
  const [filter, setFilter] = useState<NoteFilter>(ALL_NOTES); // for the notes to oneself
  const [replaced, setReplaced] = useState<string[]>([]); // notes that were written again, until the old ones are taken back
  const uploaded = useRef(new Map<number, SentFile>()); // so that a second try does not send them to the server again
  const view = useView();
  const formats = !!view && atLeast(view.level, 'standard'); // at Simple there is less to see
  const [formatting, setFormatting] = useState(false); // writing a note with the buttons for it
  const textRef = useRef<HTMLTextAreaElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const insideRef = useRef<HTMLDivElement>(null);
  const atEnd = useRef(true);
  const [toFind, setToFind] = useState(find); // the message that a search led to

  const me = self;
  const inGroup = people.length > 1;
  const toMyself = everyone === me;
  const messages = conversation?.messages ?? NO_MESSAGES;
  const { known, isStranger, isTrusted, accept, hide } = useDmPeople(conversations);
  const notes = useMemo(() => (replaced.length ? messages.filter(m => !replaced.includes(m.id)) : messages), [messages, replaced]);
  const keptNotes = useKeptNotes();
  const { given, asks, give, stop, no } = useGroupLinks(conversations);
  const link = conversation && inGroup ? linkOf(given, conversation.ids) : undefined;
  const [copied, setCopied] = useState(false);
  const write = useWrite();
  const stranger = !!conversation && isStranger(conversation);
  const nameOf = useNames(people);
  const newcomers = useMemo(() => (conversation ? newSince(conversation, me) : []), [conversation, me]);
  const groupKey = people.join();
  const colourOf = useMemo(() => {
    const colours = coloursOf([me, ...groupKey.split(',')], COLOURS.length); // with the user, so that all of them see the same
    return (pubkey: string) => COLOURS[colours.get(pubkey) ?? 0];
  }, [me, groupKey]);
  // The search for their relays can lead to a relay of theirs, so a stranger's waits until the user answers or accepts.
  // So does everyone's until it is sure who is a stranger.
  const friends = known && (conversation ? !stranger : people.every(isTrusted));
  const tooLarge = people.length > MAX_GROUP;
  const quiet = tooLarge || (!friends && !text.trim() && files.items.length === 0 && !post && !keep);
  const { relays, retry } = useRelaysOf(toMyself || quiet ? NOBODY : people);
  const servers = useMediaServers(me || null, files.items.length > 0);
  const [chosen, setChosen] = useState<DmProtocol | null>(null);
  const [blocked, setBlocked] = useState(false); // tells why one cannot react here, or send a file
  const peer = inGroup ? null : relays?.get(people[0]) ?? null;
  const without = inGroup && relays ? people.filter(p => !Array.isArray(relays.get(p)?.list)) : []; // they cannot get anything here
  // null while Nostru looks. A group exists only in the new kind.
  const path = toMyself ? 'nip17'
    : inGroup ? (!relays ? null : without.length === people.length ? 'ask' : 'nip17')
    : peer && (chosen ?? choosePath(messages, people[0], peer.list));
  const subject = newSubject || conversation?.subject || '';
  const styled = toMyself && formats && formatting;
  const [recording, setRecording] = useState(false);
  const [caret, setCaret] = useState(0);
  const typed = toMyself ? beginsLink(text, caret) : null; // after [[ the names of the notes are offered
  const names = useMemo(() => (typed === null ? [] : suggestNames(notesOf(notes), typed)), [typed, notes]);
  const takeName = (name: string) => {
    const next = putName(text, caret, name);
    setText(next.text);
    setCaret(next.caret);
    requestAnimationFrame(() => { textRef.current?.focus(); textRef.current?.setSelectionRange(next.caret, next.caret); });
  };
  const title = toMyself ? 'Notes to yourself' : subject || listed(people.map(nameOf));

  const toEnd = useCallback(() => {
    if (atEnd.current && listRef.current) listRef.current.scrollTop = listRef.current.scrollHeight;
  }, []);
  const held = !!toFind && messages.some(m => m.id === toFind);
  useEffect(() => {
    atEnd.current = !toMyself && !held; // notes have the newest at the top
    toEnd();
    if (held) insideRef.current?.querySelector(`[data-message="${toFind}"]`)?.scrollIntoView({ block: 'center' });
  }, [messages.length, toEnd, toMyself, held, toFind]);
  useReadHere(conversation);
  // A post in a message loads late and makes the list longer
  useEffect(() => {
    const watch = new ResizeObserver(toEnd);
    watch.observe(listRef.current!);
    watch.observe(insideRef.current!);
    return () => watch.disconnect();
  }, [toEnd]);

  // Pictures that come from the box for a new post
  const arrived = useRef(keep?.add ?? []);
  const { add: addFile } = files;
  useEffect(() => {
    if (arrived.current.length) addFile(arrived.current);
    arrived.current = [];
  }, [addFile]);
  const onKept = useRef(keep?.onKept);

  const deliver = async (out: Outgoing | Rumor, only?: string[]): Promise<Sent> => {
    if (!path || path === 'ask') throw new Error('Nostru does not know yet where to send it.');
    const sign = conversation || place ? (conversation ?? place)!.group : fresh;
    const isNew = ('content' in out || 'file' in out) && !('kind' in out);
    const signed = isNew ? { ...out, ...(inGroup && sign ? { signs: [signTag(sign)] } : {}), ...(lasts && !toMyself ? { expires: Math.floor(Date.now() / 1000) + lasts } : {}) } : out;
    const sent = await sendDM(people, signed, path, relays ?? new Map(), only);
    const { missed: whom, rumor } = sent;
    if (whom.length && rumor) setMissed(list => [...list, { people: whom, rumor }]);
    if (sent.copy !== 'kept') {
      setNotice(`Sent. But the relays where you receive messages did not take your own copy, so an answer may not reach you.${sent.copy === 'lost' ? ' The copy disappears here when you close Nostru.' : ''} In Messages, press Check them.`);
    }
    return sent;
  };

  // One thing at a time, with what went wrong under the messages
  const work = async (what: () => Promise<unknown>) => {
    if (sending || !path || path === 'ask') return;
    setSending(true);
    setError('');
    setNotice('');
    setMissed([]);
    try {
      await what();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Send failed');
    } finally {
      setSending(false);
    }
  };

  const upload = async ({ id: which, file: ready }: (typeof files.items)[number]) => {
    if (!ndk) throw new Error('Nostru is not connected yet. Try again in a moment.');
    const made = uploaded.current.get(which);
    const file = made ? { ...made, name: ready!.name } : await uploadFile(ready!, servers ?? await findMediaServers(ndk, me), sign); // it can have got another title since
    uploaded.current.set(which, file);
    return file;
  };

  // The corrected message goes out with the old date, then the old one is taken back. Whoever has Nostru sees one message.
  const edit = (message: TalkMessage) => {
    setAnswerTo(null);
    setEditing({ message, before: editing?.before ?? text });
    setText(message.content);
    requestAnimationFrame(() => textRef.current?.focus());
  };
  const endEdit = () => {
    setText(editing?.before ?? '');
    setEditing(null);
  };
  const saveEdit = async () => {
    const { message } = editing!;
    const content = text.trim();
    if (content !== message.content.trim()) {
      const sign = conversation?.group;
      const rumor = writeRumor({ content, answerTo: message.about?.[0], subject: message.subject, edits: message.id, expires: message.expires, signs: inGroup && sign ? [signTag(sign)] : [] }, people, me, message.timestamp);
      await deliver(rumor);
      await deliver({ takeBack: [message.id] });
    }
    endEdit();
  };
  // First the others are asked, since afterwards this message is not here any more
  const remove = async (message: TalkMessage, everyone: boolean) => {
    if (everyone) await deliver({ takeBack: [message.id] });
    const failed = await erase([message], stranger);
    if (failed) setNotice(failed);
  };

  // The words first, and the files as answers to them, so that they stay together
  const sendNote = async () => {
    const ready = [];
    for (const item of files.items) ready.push({ item, file: await upload(item) });
    const subject = filter.label ?? undefined;
    const words = withoutEmptyTasks(text);
    const content = attached ? withQuote(words, quoteOf(attached)) : words;
    let note: string | undefined;
    if (content) {
      note = (await deliver({ content, subject })).rumor?.id;
      setText('');
      setAttached(null);
    }
    if (kept) {
      const { rumor } = await deliver({ file: kept, answerTo: note, subject: note ? undefined : subject });
      note ??= rumor?.id;
      setKept(null);
    }
    for (const { item, file } of ready) {
      const { rumor } = await deliver({ file, answerTo: note, subject: note ? undefined : subject });
      note ??= rumor?.id;
      files.remove(item.id);
    }
    files.clear();
    onKept.current?.();
    onKept.current = undefined;
    setFilter({ ...ALL_NOTES, label: filter.label });
  };

  // Nobody can change a message that went out, so the note is written again with its old date, and the old one is taken
  // back. In this order nothing is lost when a relay fails in between.
  const changeNote = async (note: Note, change: { content?: string; label?: string; name?: string }) => {
    const follow = change.content ? followName(notesOf(notes), note.message.id, change.content) : []; // the links to it keep leading to it
    await writeAgain(note, change);
    for (const other of follow) await writeAgain(other.note, { content: other.content });
  };
  const writeAgain = async ({ message, files: attachments, label, pins, archived, reminder }: Note, change: { content?: string; label?: string; name?: string }) => {
    const subject = (change.label ?? label) || undefined;
    const again = (out: Outgoing, at: number) => deliver(writeRumor(out, [me], me, at));
    const wrote = message.file && change.content; // words for what was only a file: they come first, and the file answers them
    const { rumor } = await again(wrote ? { content: wrote, subject } : message.file ? { file: change.name ? { ...message.file, name: change.name } : message.file, subject } : { content: change.content ?? message.content, subject }, message.timestamp);
    for (const m of wrote ? [message, ...attachments] : attachments) if (m.file) await again({ file: m.file, answerTo: rumor!.id }, m.timestamp);
    const to = { ...message, id: rumor!.id, ...(wrote ? { file: undefined } : {}) };
    if (pins.length) await deliver({ reaction: PIN, to });
    if (archived.length) await deliver({ reaction: ARCHIVED, to });
    if (reminder) await deliver({ reaction: reminderAt(reminder.at), to });
    const old = [message, ...attachments].map(m => m.id);
    setReplaced(old); // the new one is there, and nobody needs to see both
    try {
      await deliver({ takeBack: old });
    } finally {
      setReplaced([]);
    }
  };

  // The new time first, for the same reason
  const remind = async ({ message, reminder }: Note, at: number | null) => {
    if (at) await deliver({ reaction: reminderAt(at), to: message });
    if (reminder) await deliver({ takeBack: reminder.ids });
  };

  const archive = async (note: Note) => {
    if (note.archived.length) { await deliver({ takeBack: note.archived }); return; }
    await deliver({ reaction: ARCHIVED, to: note.message });
    await remind(note, null);
  };

  // For relays that dropped old notes, or new ones. The notes keep their ids, so none shows up twice.
  const [resent, setResent] = useState('');
  const sendAgain = async () => {
    const rumors = (keptNotes ?? []).filter(m => m.type !== 'deletion').map(rumorOf);
    const ready = rumors.filter(rumor => rumor !== null);
    try {
      for (const [i, rumor] of ready.entries()) {
        setResent(`Sending ${i + 1} of ${ready.length}...`);
        await deliver(rumor);
      }
    } finally {
      setResent('');
    }
    const left = rumors.length - ready.length;
    setNotice(`Your message relays have your notes again.${left ? ` ${left} that another app wrote could not be sent.` : ''}`);
  };

  const canSend = (!!(toMyself ? withoutEmptyTasks(text) : text.trim()) || !!attached || !!kept || files.items.length > 0) && files.ready && !sending && !recording && !!path && path !== 'ask' && (toMyself || lasts !== null);
  const handleSend = () => {
    if (!canSend) return;
    if (toMyself) { void work(sendNote); return; }
    if (editing) { if (text.trim()) void work(saveEdit); return; }
    void work(async () => {
      const first = { answerTo: path === 'nip17' ? answerTo?.id : undefined, subject: newSubject || undefined };
      let more = first;
      const sent = () => {
        more = { answerTo: undefined, subject: undefined };
        setAnswerTo(null);
        setNewSubject('');
      };
      for (const item of files.items) {
        await deliver({ file: await upload(item), ...more });
        files.remove(item.id);
        sent();
      }
      const content = attached ? withQuote(text, quoteOf(attached)) : text.trim();
      if (content) {
        await deliver({ content, ...more });
        sent();
      }
      setText('');
      setAttached(null);
      files.clear();
    });
  };

  const copyLink = async () => {
    if (!conversation) return;
    try {
      const { token } = await give(conversation.ids);
      await navigator.clipboard.writeText(linkTo({ host: me, token }));
      setCopied(true);
      setTimeout(() => setCopied(false), 3000);
    } catch {
      setError('The link could not be copied.');
    }
  };

  const addFiles = path === 'nip17' ? files.add : () => setBlocked(true);
  return (
    <div className="flex flex-col h-full">
      <div className="px-4 py-2 border-b border-zinc-100 dark:border-zinc-800 shrink-0">
        {renaming ? (
          <form onSubmit={e => { e.preventDefault(); setRenaming(false); }} className="flex gap-2">
            <input autoFocus value={newSubject} onChange={e => setNewSubject(e.target.value)} maxLength={MAX_SUBJECT} placeholder={conversation?.subject || 'Name of the group'} aria-label="Name of the group"
              className={`${FIELD} min-w-0 flex-1`} />
            <Button type="submit">Done</Button>
          </form>
        ) : (
          <div className="flex items-center gap-1.5">
            <p className="text-sm font-medium truncate">{title}</p>
            {inGroup && <button type="button" onClick={() => setRenaming(true)} aria-label="Change the name" title="Change the name" className="shrink-0 text-zinc-400 hover:text-accent"><IconPencil size={13} /></button>}
          </div>
        )}
        {inGroup ? (
          <button type="button" onClick={() => setShowPeople(s => !s)} aria-expanded={showPeople} className="flex items-center gap-1 text-xs text-zinc-400 hover:text-accent">
            You and {people.length} others <IconChevronDown size={12} className={showPeople ? 'rotate-180' : ''} />
          </button>
        ) : !toMyself && <p className="text-xs text-zinc-400 font-mono truncate">{encodePubkey(people[0]).slice(0, 20)}...</p>}
        {!inGroup && !toMyself && <StatusLine pubkey={people[0]} />}
        {inGroup && showPeople && (
          <div className="mt-1 space-y-0.5 text-xs">
            {people.map(p => (
              <p key={p} className="flex items-center gap-2">
                <button type="button" onClick={() => push({ view: 'profile', pubkey: p })} className={`truncate font-medium hover:underline ${colourOf(p).name}`}>{nameOf(p)}</button>
                {without.includes(p) && <span className="text-amber-600 dark:text-amber-400">cannot get messages here</span>}
              </p>
            ))}
            <p className="pt-1 text-zinc-400">Everyone sees who is in the group, and can add people. Those see only what is written from then on. Nobody can be taken out: for that, make another group.</p>
            {conversation && (
              <p className="flex flex-wrap gap-x-3 gap-y-1">
                {people.length < MAX_GROUP && path === 'nip17' && <>
                  <button type="button" onClick={() => push({ view: 'write-to', addTo: conversation })} className="text-accent hover:underline">Add people</button>
                  <button type="button" onClick={() => void copyLink()} className="text-accent hover:underline">{copied ? 'Copied' : 'Copy a link to join'}</button>
                </>}
                <button type="button" onClick={() => { void hide(conversation.ids).then(pop); }} className="text-red-500 hover:underline">Hide this group</button>
              </p>
            )}
            {link && conversation && (
              <p className="text-zinc-400">
                Whoever has the link can ask to join, until {exactTime(link.at + LINK_DAYS * 24 * 3600)}. You let them in or not.{' '}
                <button type="button" onClick={() => { setCopied(false); void stop(conversation.ids); }} className="text-accent hover:underline">Turn the link off</button>
              </p>
            )}
          </div>
        )}
        {newSubject && conversation && newSubject !== conversation.subject && !renaming && <p className="text-xs text-zinc-400">The new name goes out with your next message{lasts ? ', and disappears with it' : ''}.</p>}
        <p className="text-xs text-zinc-400 mt-0.5">
          {toMyself && 'Encrypted, on your own message relays and in a copy on this computer.'}
          {!path && (tooLarge ? `This group has more than ${MAX_GROUP} people. You can read it here, but not answer.` : quiet ? (stranger ? 'Nostru looks for their relays only when you begin to answer, so they do not learn that you read this.' : 'Nostru looks for their relays when you begin to write.') : 'Looking for the relays where they receive messages...')}
          {path === 'nip17' && !toMyself && 'New private messages (NIP-17): relays do not see who wrote them.'}
          {path === 'nip04' && 'Old messages (NIP-04): the text is encrypted, but relays see who writes to whom, and when.'}
          {path === 'nip04' && !!lasts && ' They do not disappear.'}
          {path === 'nip04' && Array.isArray(peer?.list) && (
            <>{' '}<button type="button" onClick={() => setChosen('nip17')} className="text-accent hover:underline">Switch to NIP-17</button></>
          )}
        </p>
        {inGroup && without.length > 0 && (
          <p className="mt-0.5 text-xs text-amber-600 dark:text-amber-400">
            {listed(without.map(nameOf))} {without.length === 1 ? 'has' : 'have'} no message relays, so what is written here does not reach {without.length === 1 ? 'this person' : 'them'}.{' '}
            <button type="button" onClick={retry} className="text-accent hover:underline">Look again</button>
          </p>
        )}
      </div>

      {toMyself && (messages.length > 0 || post || keep) && <div className="px-4 pb-2 border-b border-zinc-100 dark:border-zinc-800 shrink-0"><NotesBar messages={notes} filter={filter} onFilter={setFilter} busy={sending} state={resent} onSendAgain={remote ? undefined : () => void work(sendAgain)} /></div>}
      {path === 'nip17' && <MessageRelaysBox onlyWhenMissing />}
      <PhoneBox />
      {conversation && asks.filter(ask => ask.room.id === conversation.id).map(ask => <AskBox key={ask.message.id} ask={ask} onNo={() => void no(ask.message.id)} />)}

      <div ref={listRef} onPointerDown={() => setToFind(undefined)} onWheel={() => setToFind(undefined)} onScroll={e => { const { scrollHeight, scrollTop, clientHeight } = e.currentTarget; atEnd.current = !toMyself && !toFind && scrollHeight - scrollTop - clientHeight < 40; }}
        className={`flex-1 overflow-y-auto ${toMyself ? 'order-2' : ''}`}>
        <div ref={insideRef} className="px-3 py-3 space-y-2">
        {toMyself ? (
          <NotesList messages={notes} filter={filter} onFilter={setFilter} busy={sending}
            onPost={write ?? undefined}
            onNew={name => { setText(t => t.trim() ? t : `${name}\n`); textRef.current?.focus(); }}
            onArticle={formats ? words => push({ view: 'write-article', text: words }) : undefined}
            formats={formats}
            onArchive={note => { void work(() => archive(note)); }}
            onRemind={(note, at) => { void work(() => remind(note, at)); }}
            onPin={({ message, pins }) => { void work(() => deliver(pins.length ? { takeBack: pins } : { reaction: PIN, to: message })); }}
            onChange={(note, change) => work(() => changeNote(note, change))}
            onDelete={({ message, files: attachments }) => { void work(() => deliver({ takeBack: [message, ...attachments].map(m => m.id) })); }} />
        ) : messages.length === 0 ? (
          <p className="text-center text-xs text-zinc-400 mt-8">No messages yet. Say hello!</p>
        ) : (
          messages.map((msg, i) => (
            <Fragment key={msg.id}>
            {(msg.joined ?? msg.added) && <p title={exactTime(msg.timestamp)} className="py-1 text-center text-xs text-zinc-400">{msg.from === me ? 'You' : nameOf(msg.from)} added {listed((msg.joined ?? msg.added)!.map(p => (p === me ? 'you' : nameOf(p))))}</p>}
            {!msg.added && <div data-message={msg.id} className={msg.id === toFind ? 'rounded-md bg-accent/10 ring-4 ring-accent/10' : ''}><Guard small what="This message"><MessageBubble msg={msg} me={me} nameOf={nameOf} colourOf={inGroup ? colourOf : undefined} first={messages[i - 1]?.from !== msg.from} onPerson={pubkey => push({ view: 'profile', pubkey })} trusted={isTrusted(msg.from)}
              answered={msg.about && (messages.find(m => m.id === msg.about?.[0]) ?? null)}
              onAnswer={() => { if (editing) endEdit(); setAnswerTo(msg); textRef.current?.focus(); }}
              onReact={emoji => { void work(() => deliver({ reaction: emoji, to: msg })); }}
              onKeep={() => push({ view: 'conversation', people: [me], keep: { content: keptText(msg, msg.from === me ? 'You' : nameOf(msg.from)), file: msg.file } })}
              onTakeBack={ids => { void work(() => deliver({ takeBack: ids })); }}
              onEdit={path === 'nip17' && msg.protocol === 'nip17' && msg.from === me && !msg.file && msg.content ? () => edit(msg) : undefined}
              forAll={path === 'nip17' && msg.protocol === 'nip17' && msg.from === me}
              onDelete={everyone => { if (editing?.message.id === msg.id) endEdit(); void (everyone ? work(() => remove(msg, true)) : remove(msg, false).catch(() => setError('Nostru could not delete it. Try again in a moment.'))); }}
              onBlocked={path === 'nip17' ? undefined : () => setBlocked(true)} /></Guard></div>}
            </Fragment>
          ))
        )}
        </div>
      </div>

      <div className={`shrink-0 px-3 pb-3 pt-2 border-zinc-100 dark:border-zinc-800 ${toMyself ? 'order-1 border-b' : 'border-t'}`}>
        {toMyself && linesOf(text).some(line => line.done !== null) && <p className="text-xs text-zinc-400 mb-1">Enter starts the next line. On an empty one it ends the list. The arrow saves it.</p>}
        {toMyself && filter.label && <p className="text-xs text-zinc-400 mb-1">This note gets the label <strong>{filter.label}</strong>.</p>}
        {error && <p role="alert" className="text-xs text-red-500 mb-1">{error}</p>}
        {sending && remote && <p className="text-xs text-zinc-400 mb-1">Your phone encrypts and signs the message. Look there if it asks you.</p>}
        {notice && <p className="text-xs text-amber-600 dark:text-amber-400 mb-1">{notice}</p>}
        {missed.length > 0 && (
          <p role="alert" className="text-xs text-amber-600 dark:text-amber-400 mb-1">
            {listed([...new Set(missed.flatMap(m => m.people))].map(nameOf))} did not get it: no relay took it.{' '}
            <button type="button" disabled={sending} onClick={() => void work(async () => { for (const { people: whom, rumor } of missed) await deliver(rumor, whom); })} className="text-accent hover:underline">Send it again</button>
          </p>
        )}
        {path === 'ask' && inGroup && <p className="mb-2 text-xs text-zinc-500">Nobody in this group can get private messages of the new kind (NIP-17) yet.</p>}
        {path === 'ask' && peer && (
          <div className="mb-2 px-3 py-2.5 rounded-md border border-amber-300 dark:border-amber-800 text-xs text-zinc-600 dark:text-zinc-300">
            <p className="leading-relaxed">
              {peer.list === 'uncertain'
                ? 'Too few relays answered, so Nostru does not know whether this person can get the new private messages (NIP-17).'
                : 'The app of this person does not take the new private messages (NIP-17) yet.'}{' '}
              You can send the old kind (NIP-04): the text stays encrypted, but relays see that you write to each other, and when.
            </p>
            <div className="flex gap-2 mt-2">
              <Button onClick={retry}>Look again</Button>
              <Button onClick={() => setChosen('nip04')}>Use the old kind</Button>
            </div>
          </div>
        )}
        {blocked && path !== 'nip17' && (
          <div role="status" className="mb-2 px-3 py-2.5 rounded-md border border-zinc-200 dark:border-zinc-800 text-xs text-zinc-500">
            <p className="leading-relaxed">
              {!path ? 'Nostru is still looking for the relays where they receive messages. Try again in a moment.'
                : Array.isArray(peer?.list) ? 'This conversation uses the old kind of messages (NIP-04), without files, reactions and answers to one message. This person can get the new kind too.'
                : 'Files, reactions and answers to one message work only in the new kind of messages (NIP-17), and Nostru found no relays where they get those.'}
            </p>
            <div className="flex gap-2 mt-2">
              {path && (Array.isArray(peer?.list)
                ? <Button onClick={() => { setChosen('nip17'); setBlocked(false); }}>Switch to NIP-17</Button>
                : <Button onClick={retry}>Look again</Button>)}
              <Button onClick={() => setBlocked(false)}>Close</Button>
            </div>
          </div>
        )}
        {attached && <div className="mb-2"><QuotedPost event={attached} onRemove={() => setAttached(null)} removeLabel="Do not send it" /></div>}
        {editing && (
          <div className="mb-2 flex items-center gap-2 border-l-2 border-accent pl-2 text-xs text-zinc-500">
            <IconPencil size={13} className="shrink-0" />
            <span className="min-w-0 flex-1">You are editing a message. An app that does not know this shows both, the old one and the new one.</span>
            <button type="button" onClick={endEdit} disabled={sending} aria-label="Leave it as it was" title="Leave it as it was" className="shrink-0 text-zinc-400 hover:text-red-500"><IconX size={13} /></button>
          </div>
        )}
        {answerTo && path === 'nip17' && (
          <div className="flex items-center gap-2 mb-2 pl-2 border-l-2 border-accent text-xs text-zinc-500">
            <IconArrowBackUp size={13} className="shrink-0" />
            <span className="private flex-1 min-w-0 truncate">{answerTo.from === me ? 'You' : nameOf(answerTo.from)}: {previewOf(answerTo)}</span>
            <button type="button" onClick={() => setAnswerTo(null)} aria-label="Do not answer it" title="Do not answer it" className="shrink-0 text-zinc-400 hover:text-red-500"><IconX size={13} /></button>
          </div>
        )}
        {newcomers.length > 0 && !stranger && (
          <p role="status" className="mb-2 text-xs text-amber-600 dark:text-amber-400">
            {listed(newcomers.map(nameOf))} {newcomers.length === 1 ? 'is' : 'are'} new here since you last wrote. What you write now goes to them too.
          </p>
        )}
        {stranger && conversation && (
          <div className="mb-2 px-3 py-2.5 rounded-md border border-zinc-200 dark:border-zinc-800 text-xs text-zinc-500">
            <p className="leading-relaxed">
              {inGroup ? 'You do not know who writes in this group. If you answer, everyone in it sees that you read this.'
                : 'You do not follow this person and never wrote to them. If you answer, they know that you read this.'}
            </p>
            <div className="flex gap-2 mt-2">
              <Button look="main" onClick={() => void accept(conversation.ids)}>Accept</Button>
              {inGroup
                ? <Button onClick={() => { void hide(conversation.ids).then(pop); }} className="!text-red-500 dark:!text-red-400">Hide this group</Button>
                : <Button onClick={() => { void addBlock(me, people[0]).then(pop); }} className="!text-red-500 dark:!text-red-400">Block</Button>}
            </div>
          </div>
        )}
        {kept && (
          <p className="flex items-center gap-2 mb-2 text-xs text-zinc-500">
            <IconFile size={16} className="shrink-0" />
            <span className="flex-1 min-w-0 break-words">{kept.name || `A ${kindOf(kept.type)}`}</span>
            <button type="button" onClick={() => setKept(null)} disabled={sending} aria-label="Do not save the file" title="Do not save the file" className="shrink-0 text-zinc-400 hover:text-red-500 disabled:opacity-40"><IconX size={14} /></button>
          </p>
        )}
        {names.length > 0 && (
          <div role="group" aria-label="Notes to name" className="private mb-2 divide-y divide-zinc-200 overflow-hidden rounded-md border border-zinc-200 dark:divide-zinc-800 dark:border-zinc-800">
            {names.map(name => (
              <button key={name} type="button" onMouseDown={e => e.preventDefault()} onClick={() => takeName(name)} className={`${ROW_BUTTON} truncate text-xs`}>{name}</button>
            ))}
          </div>
        )}
        <FileTray files={files} servers={servers} busy={sending} onlyMe={toMyself} />
        {styled && (
          <div className="mb-1.5 space-y-1">
            <FormatBar box={textRef} onText={setText} formats={NOTE_FORMATS} disabled={sending} />
            <p className="text-xs text-zinc-400">Enter starts a new line. The arrow saves the note, or Ctrl or Cmd with Enter.</p>
          </div>
        )}
        {path === 'nip17' && !toMyself && !editing && lasts !== null && <DisappearPick lasts={lasts} onChange={setLasts} disabled={sending} />}
        <WithExtras above onGif={gif => { setText(t => `${t.trimEnd()} ${gif}`.trim()); textRef.current?.focus(); }}
          onEmoji={emoji => putIn(textRef.current, text, emoji, setText)} disabled={sending}>
          {extras => (
            <div className="flex items-end gap-2">
              <div className="flex items-center gap-1.5 pb-2">
                <FileButton onFiles={files.add} disabled={sending} onBlocked={path === 'nip17' ? undefined : () => setBlocked(true)} />
                <VoiceButton onVoice={file => { addFiles([file]); textRef.current?.focus(); }} onRecording={setRecording} disabled={sending} onBlocked={path === 'nip17' ? undefined : () => setBlocked(true)} />
                {extras}
                {toMyself && (
                  <button type="button" onClick={() => { setText(toggleTasks); textRef.current?.focus(); }} disabled={sending} aria-label="Make it a checklist" title="Make it a checklist"
                    className="text-zinc-400 hover:text-accent disabled:opacity-40 transition-colors"><IconListCheck size={17} /></button>
                )}
                {toMyself && formats && (
                  <button type="button" onClick={() => { setFormatting(f => !f); textRef.current?.focus(); }} disabled={sending} aria-pressed={formatting} aria-label="Formatting" title="Formatting: bold, headings, lists"
                    className={`${formatting ? 'text-accent' : 'text-zinc-400'} hover:text-accent disabled:opacity-40 transition-colors`}><IconTypography size={17} /></button>
                )}
              </div>
              <textarea
                ref={textRef}
                autoFocus={!!post || !!keep || !toMyself}
                value={text}
                onChange={e => { setText(e.target.value); setCaret(e.target.selectionStart); }}
                onSelect={e => setCaret(e.currentTarget.selectionStart)}
                onKeyDown={e => {
                  if (e.key === 'Tab' && !e.shiftKey && names.length > 0) { e.preventDefault(); takeName(names[0]); return; }
                  if (toMyself && continuesTasks(e, text, setText)) return;
                  if (styled && onFormatKey(e, setText)) return;
                  if (e.key === 'Enter' && !e.nativeEvent.isComposing && (styled ? e.metaKey || e.ctrlKey : !e.shiftKey)) { e.preventDefault(); handleSend(); }
                }}
                {...takesFiles(addFiles)}
                rows={styled ? Math.min(12, Math.max(5, text.split('\n').length)) : toMyself ? Math.min(5, text.split('\n').length) : 1}
                placeholder={attached || kept || files.items.length > 0 ? 'Add a few words...' : toMyself ? 'Write a note...' : 'Message...'}
                className={`flex-1 min-w-0 px-3 py-2 text-sm rounded-2xl border border-zinc-200 dark:border-zinc-700 bg-transparent focus:outline-none focus:ring-1 focus:ring-accent resize-none overflow-y-auto ${styled ? 'max-h-72' : 'max-h-28'}`}
              />
              <button
                onClick={handleSend}
                disabled={!canSend}
                aria-label="Send"
                className="w-9 h-9 rounded-full bg-accent text-white flex items-center justify-center shrink-0 disabled:opacity-40 disabled:cursor-not-allowed hover:bg-accent/90 transition-colors"
              >
                {sending
                  ? <span className="w-3.5 h-3.5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                  : <IconSend size={15} />
                }
              </button>
            </div>
          )}
        </WithExtras>
      </div>
    </div>
  );
}
