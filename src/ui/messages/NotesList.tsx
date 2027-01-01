import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { IconAlarm, IconArchive, IconArchiveOff, IconArticle, IconCheck, IconCopy, IconDots, IconEdit, IconPencil, IconPin, IconPinnedOff, IconPlus, IconSearch, IconTag, IconTextPlus, IconTrash } from '@tabler/icons-react';
import { cleanLabel, findNotes, isDue, labelsOf, MAX_LABEL, notesAsText, notesOf, sameLabel, type Note, type NoteKind } from '../../core/dm/notes';
import { forField } from '../../core/dm/reminders';
import { countTasks, enterInTasks, tick, withoutEmptyTasks } from '../../core/dm/tasks';
import { readShared } from '../../core/dm/shared';
import type { Format } from '../../core/text/format';
import type { TalkMessage } from '../../core/dm/types';
import { withoutMarks } from '../../core/text/simple';
import { exactTime, relativeTime } from '../../core/time';
import { FormatBar, onFormatKey } from '../format/FormatBar';
import { SimpleText } from '../format/SimpleText';
import { voiceOf, withTitle } from '../../core/media/voice';
import { nameOfNote, namedIn, noteNamed } from '../../core/dm/links';
import { NoteLinkContext } from './NoteLinks';
import { SentFileView } from './SentFileView';
import { SharedItems } from './SharedItems';
import { TimePicker } from '../components/TimePicker';
import { useMinute } from './reminders';

const LONG = 400; // letters; longer notes open with a click
const MOST_LINES = 10; // of a checklist
const fieldClass = 'min-w-0 px-2 py-1 text-xs rounded border border-zinc-200 dark:border-zinc-700 bg-transparent focus:outline-none focus:ring-1 focus:ring-accent';
const chipClass = (on: boolean) => `shrink-0 max-w-[12rem] truncate px-2.5 py-1 rounded-full text-xs transition-colors ${
  on ? 'bg-accent text-white' : 'bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300 hover:text-accent'}`;
const KINDS: { kind: NoteKind; name: string }[] = [
  { kind: 'todo', name: 'To do' }, { kind: 'reminders', name: 'Reminders' }, { kind: 'links', name: 'Links' }, { kind: 'files', name: 'Files' }, { kind: 'archive', name: 'Archive' },
];
export const NOTE_FORMATS: Format[] = ['heading', 'bold', 'italic', 'strike', 'link', 'list', 'numbers', 'quote', 'code'];
const TICK_MS = 1500; // several ticks go out together

export interface NoteFilter { text: string; label: string | null; kind: NoteKind } // label null: all of them
export const ALL_NOTES: NoteFilter = { text: '', label: null, kind: 'all' };

function LabelInput({ start = '', labels, onDone }: { start?: string; labels: string[]; onDone: (label: string | null) => void }) {
  const [text, setText] = useState(start);
  const listId = useId();
  return (
    <form onSubmit={e => { e.preventDefault(); onDone(cleanLabel(text)); }} className="flex items-center gap-1.5">
      <input autoFocus list={listId} value={text} onChange={e => setText(e.target.value)} maxLength={MAX_LABEL} placeholder="Label" aria-label="Label"
        onKeyDown={e => { if (e.key === 'Escape') { e.stopPropagation(); onDone(null); } }} className={`${fieldClass} w-32`} />
      <datalist id={listId}>{labels.map(label => <option key={label} value={label} />)}</datalist>
      <button type="submit" className="text-xs text-accent hover:underline">Save</button>
      <button type="button" onClick={() => onDone(null)} className="text-xs text-zinc-400 hover:underline">Cancel</button>
    </form>
  );
}

// Enter in a checklist. true: it was one, and the text has the next line.
export function continuesTasks(e: KeyboardEvent<HTMLTextAreaElement>, text: string, onText: (text: string) => void): boolean {
  if (e.key !== 'Enter' || e.shiftKey || e.metaKey || e.ctrlKey || e.nativeEvent.isComposing) return false;
  const box = e.currentTarget;
  const next = box.selectionStart === box.selectionEnd ? enterInTasks(text, box.selectionStart) : null;
  if (!next) return false;
  e.preventDefault();
  onText(next.text);
  requestAnimationFrame(() => box.setSelectionRange(next.caret, next.caret));
  return true;
}

function saveAsFile(notes: Note[]) {
  const url = URL.createObjectURL(new Blob([notesAsText(notes)], { type: 'text/plain;charset=utf-8' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = `nostru-notes-${forField(Math.floor(Date.now() / 1000)).slice(0, 10)}.txt`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}

interface BarProps {
  messages: TalkMessage[];
  filter: NoteFilter;
  onFilter: (filter: NoteFilter) => void;
  busy: boolean;
  state: string;             // how far sending them again is
  onSendAgain?: () => void;  // not with a signer app, which would be asked for each note
}

// What to look for, and the labels. The label that is chosen here is also the one that a new note gets.
export function NotesBar({ messages, filter, onFilter, busy, state, onSendAgain }: BarProps) {
  const [adding, setAdding] = useState(false);
  const [more, setMore] = useState(false);
  const notes = useMemo(() => notesOf(messages), [messages]);
  const labels = useMemo(() => labelsOf(notes), [notes]);
  const kinds = KINDS.filter(({ kind: k }) => k === filter.kind || findNotes(notes, { kind: k }).length > 0);
  const { text, label, kind } = filter;
  const isNew = !!label && !labels.some(l => sameLabel(l.label, label));
  return (
    <div className="mt-2 space-y-2">
      <div className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-zinc-100 dark:bg-zinc-800">
        <IconSearch size={14} className="text-zinc-400 shrink-0" />
        <input value={text} onChange={e => onFilter({ ...filter, text: e.target.value })} placeholder="Find a note..." aria-label="Find a note"
          className="flex-1 min-w-0 text-sm bg-transparent focus:outline-none placeholder:text-zinc-400" />
        <button type="button" onClick={() => setMore(m => !m)} aria-expanded={more} aria-label="More for all notes" title="More for all notes" className="shrink-0 text-zinc-400 hover:text-accent"><IconDots size={15} /></button>
      </div>
      {(more || state) && (
        <div className="px-3 py-2 space-y-1.5 rounded-lg border border-zinc-200 dark:border-zinc-700 text-xs text-zinc-500">
          <p>
            <button type="button" onClick={() => saveAsFile(notes)} disabled={!notes.length} className="text-accent hover:underline disabled:opacity-40">Save all notes in a file</button>{' '}
            as plain text that anyone with the file can read. Pictures and other files are only named in it.
          </p>
          {onSendAgain && (
            <p>
              <button type="button" onClick={onSendAgain} disabled={busy || !notes.length} className="text-accent hover:underline disabled:opacity-40">Send all notes to your relays again</button>{' '}
              {state || 'if you chose other message relays, or miss old notes on another computer.'}
            </p>
          )}
        </div>
      )}
      <div className="flex flex-wrap items-center gap-1.5">
        <button type="button" aria-pressed={label === null && kind === 'all'} onClick={() => onFilter({ ...filter, label: null, kind: 'all' })} className={chipClass(label === null && kind === 'all')}>All</button>
        {kinds.map(({ kind: k, name }) => (
          <button key={k} type="button" aria-pressed={kind === k} onClick={() => onFilter({ ...filter, kind: kind === k ? 'all' : k })} className={chipClass(kind === k)}>{name}</button>
        ))}
        <span className="w-px h-4 bg-zinc-200 dark:bg-zinc-700" />
        {[...labels, ...(isNew ? [{ label, count: 0 }] : [])].map(({ label: name, count }) => {
          const on = label !== null && sameLabel(label, name);
          return (
            <button key={name} type="button" aria-pressed={on} onClick={() => onFilter({ ...filter, label: on ? null : name })} className={chipClass(on)}>
              {name}{count > 0 && <span className="opacity-60"> {count}</span>}
            </button>
          );
        })}
        {adding
          ? <LabelInput labels={[]} onDone={name => { setAdding(false); if (name) onFilter({ ...filter, label: name }); }} />
          : <button type="button" onClick={() => setAdding(true)} className="shrink-0 flex items-center gap-0.5 px-1.5 py-1 text-xs text-zinc-400 hover:text-accent"><IconPlus size={12} /> New label</button>}
      </div>
    </div>
  );
}

function NoteText({ text, onTick }: { text: string; onTick?: (task: number) => void }) { // without onTick: nobody can tick here
  const [whole, setWhole] = useState(false);
  const lines = text.split('\n').length;
  const { done, all } = countTasks(text);
  const long = all ? lines > MOST_LINES + 2 : text.length > LONG || lines > 8;
  const cut = long && !whole;
  return (
    <>
      <div className={cut && !all ? 'max-h-[8.6rem] overflow-hidden [mask-image:linear-gradient(to_bottom,black_80%,transparent)]' : ''}>
        <SimpleText text={text} most={cut && all ? MOST_LINES : undefined} onTick={onTick} />
      </div>
      {all > 0 && <p className="text-xs text-zinc-400">{done} of {all} done</p>}
      {long && <button type="button" onClick={() => setWhole(w => !w)} className="text-xs text-accent hover:underline">{whole ? 'Show less' : 'Show all'}</button>}
    </>
  );
}

function ReminderInput({ has, onDone }: { has: boolean; onDone: (at: number | null | undefined) => void }) { // null: none any more; undefined: as it was
  return (
    <div className="mt-2 space-y-1.5 text-xs">
      <TimePicker onPick={onDone} onCancel={() => onDone(undefined)}>
        {has && <button type="button" onClick={() => onDone(null)} className="text-red-500 hover:underline">No reminder</button>}
      </TimePicker>
      <p className="text-zinc-400">Chrome says it while it is running, without showing the note. On another computer it does so once you opened Nostru there.</p>
    </div>
  );
}

function Tool({ label, onClick, disabled, children }: { label: string; onClick: () => void; disabled: boolean; children: ReactNode }) {
  return (
    <button type="button" onClick={onClick} disabled={disabled} aria-label={label} title={label} className="p-1 rounded text-zinc-400 hover:text-accent hover:bg-zinc-100 dark:hover:bg-zinc-800 disabled:opacity-40 transition-colors">
      {children}
    </button>
  );
}

interface Doing {
  busy: boolean;
  onPin: (note: Note) => void;
  onArchive: (note: Note) => void;
  onRemind: (note: Note, at: number | null) => void;
  onPost?: (text: string) => void; // opens the box for a new post with it
  onArticle?: (text: string) => void; // writes an article with it
  formats: boolean; // the buttons for formatting; what is formatted already shows so without them too
  onChange: (note: Note, change: { content?: string; label?: string; name?: string }) => Promise<void>; // name: of a recording
  onDelete: (note: Note) => void;
}

// What was ticked shows at once, and goes out together a moment later
function useTicks(note: Note, busy: boolean, onChange: Doing['onChange']) {
  const [ticked, setTicked] = useState<string | null>(null);
  const waiting = useRef<string | null>(null);
  const send = useRef(() => Promise.resolve());
  send.current = async () => {
    const content = waiting.current;
    if (content === null) return;
    waiting.current = null;
    if (content !== note.message.content) await onChange(note, { content });
    setTicked(null); // the note is written again by now; if that failed, it shows what is saved
  };
  useEffect(() => {
    if (busy || waiting.current === null) return;
    const timer = setTimeout(() => void send.current(), TICK_MS);
    return () => clearTimeout(timer);
  }, [ticked, busy]);
  useEffect(() => () => { void send.current(); }, []); // the user goes to another screen
  const content = ticked ?? note.message.content;
  const onTick = (task: number) => {
    waiting.current = tick(content, task);
    setTicked(waiting.current);
  };
  return { content, ticking: ticked !== null, onTick: busy ? undefined : onTick };
}

function NoteCard({ note, now, labels, named, onNamed, onLabel, busy, onPin, onArchive, onRemind, onPost, onArticle, formats, onChange, onDelete }: { note: Note; now: number; labels: string[]; named: number; onNamed: () => void; onLabel: (label: string) => void } & Doing) { // named: how many others have its name in them {
  const { message, files, label, pins, archived, reminder } = note;
  const [doing, setDoing] = useState<'edit' | 'name' | 'label' | 'delete' | 'remind' | null>(null);
  const [text, setText] = useState('');
  const editor = useRef<HTMLTextAreaElement>(null);
  const [copied, setCopied] = useState(false);
  // Ticks write the note again, so everything else waits until they went out
  const { content, ticking, onTick } = useTicks(note, busy || doing !== null, onChange);
  const { words, items } = readShared(content);
  const due = isDue(note, now);
  const pinned = pins.length > 0;
  const voice = message.file ? voiceOf(message.file.name) : null;
  const save = () => {
    setDoing(null);
    const written = withoutEmptyTasks(text);
    if (written && written !== message.content) void onChange(note, { content: written });
  };
  const copy = () => {
    void navigator.clipboard.writeText(message.content).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    });
  };
  return (
    <article className={`group rounded-xl border px-3 py-2.5 ${due ? 'border-red-500/60' : pinned ? 'border-accent/50' : 'border-zinc-200 dark:border-zinc-700'} ${busy ? 'opacity-70' : ''}`}>
      <div className="flex items-center gap-2 mb-1 text-[11px] text-zinc-400">
        {pinned && <IconPin size={12} className="text-accent shrink-0" />}
        <span title={exactTime(message.timestamp)} className="shrink-0">{relativeTime(message.timestamp)}</span>
        {label && <button type="button" onClick={() => onLabel(label)} className="min-w-0 truncate px-1.5 py-0.5 rounded-full bg-accent/10 text-accent dark:text-accent-light">{label}</button>}
        <span className="flex-1" />
        <span className="flex shrink-0 opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition-opacity">
          <Tool disabled={ticking} label={pinned ? 'Unpin' : 'Pin to the top'} onClick={() => onPin(note)}>{pinned ? <IconPinnedOff size={14} /> : <IconPin size={14} />}</Tool>
          <Tool disabled={ticking} label={reminder ? 'Change the reminder' : 'Remind me'} onClick={() => setDoing('remind')}><IconAlarm size={14} /></Tool>
          <Tool disabled={ticking} label="Change the label" onClick={() => setDoing('label')}><IconTag size={14} /></Tool>
          {message.content && <Tool disabled={ticking} label="Change the text" onClick={() => { setText(message.content); setDoing('edit'); }}><IconPencil size={14} /></Tool>}
          {message.file && <Tool disabled={ticking} label="Write something with it" onClick={() => { setText(''); setDoing('edit'); }}><IconTextPlus size={14} /></Tool>}
          {voice && <Tool disabled={ticking} label="Change the name" onClick={() => { setText(voice.title); setDoing('name'); }}><IconPencil size={14} /></Tool>}
          {message.content && <Tool disabled={ticking} label="Copy" onClick={copy}>{copied ? <IconCheck size={14} className="text-green-500" /> : <IconCopy size={14} />}</Tool>}
          {message.content && onPost && <Tool disabled={ticking} label="Write a post with it" onClick={() => onPost(withoutMarks(message.content))}><IconEdit size={14} /></Tool>}
          {message.content && onArticle && <Tool disabled={ticking} label="Write an article with it" onClick={() => onArticle(message.content)}><IconArticle size={14} /></Tool>}
          <Tool disabled={ticking} label={archived.length ? 'Back to the list' : 'Put it in the archive'} onClick={() => onArchive(note)}>{archived.length ? <IconArchiveOff size={14} /> : <IconArchive size={14} />}</Tool>
          <Tool disabled={ticking} label="Delete" onClick={() => setDoing('delete')}><IconTrash size={14} /></Tool>
        </span>
      </div>
      {reminder && doing !== 'remind' && (
        <p className={`flex flex-wrap items-center gap-x-2 mb-1 text-xs ${due ? 'text-red-600 dark:text-red-400' : 'text-zinc-400'}`}>
          <span className="inline-flex items-center gap-1"><IconAlarm size={13} /> {exactTime(reminder.at)}</span>
          {due && <button type="button" disabled={busy || ticking} onClick={() => onRemind(note, null)} className="text-accent hover:underline">Done</button>}
          {due && <button type="button" disabled={busy || ticking} onClick={() => setDoing('remind')} className="text-accent hover:underline">Later</button>}
        </p>
      )}
      {doing === 'name' && (
        <form onSubmit={e => { e.preventDefault(); setDoing(null); const name = withTitle(message.file!.name!, text); if (name !== message.file!.name) void onChange(note, { name }); }} className="mb-1.5 flex items-center gap-3 text-xs">
          <input autoFocus value={text} onChange={e => setText(e.target.value)} onKeyDown={e => { if (e.key === 'Escape') { e.stopPropagation(); setDoing(null); } }} maxLength={60} placeholder="Name of the recording" aria-label="Name of the recording" className={`${fieldClass} min-w-0 flex-1 text-sm`} />
          <button type="submit" className="text-accent hover:underline">Save</button>
          <button type="button" onClick={() => setDoing(null)} className="text-zinc-400 hover:underline">Cancel</button>
        </form>
      )}
      {doing === 'edit' ? (
        <div className="space-y-1.5">
          {formats && <FormatBar box={editor} onText={setText} formats={NOTE_FORMATS} />}
          <textarea ref={editor} autoFocus value={text} onChange={e => setText(e.target.value)} rows={Math.min(12, text.split('\n').length + 2)} aria-label="Text of the note"
            onKeyDown={e => {
              if (continuesTasks(e, text, setText) || (formats && onFormatKey(e, setText))) return;
              if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) { e.preventDefault(); save(); }
              if (e.key === 'Escape') { e.stopPropagation(); setDoing(null); }
            }}
            className={`${fieldClass} w-full text-sm resize-y`} />
          <p className="flex gap-3 text-xs">
            <button type="button" onClick={save} className="text-accent hover:underline">Save</button>
            <button type="button" onClick={() => setDoing(null)} className="text-zinc-400 hover:underline">Cancel</button>
          </p>
        </div>
      ) : (
        <div className="private space-y-1.5">
          {words && <NoteText text={words} onTick={onTick} />}
          {items.length > 0 && <SharedItems items={items} trusted />}
          {[message, ...files].map(m => m.file && <SentFileView key={m.id} file={m.file} trusted />)}
          {named > 0 && <button type="button" onClick={onNamed} className="text-xs text-zinc-400 hover:text-accent hover:underline">{named === 1 ? 'Another note names this one' : `${named} other notes name this one`}</button>}
        </div>
      )}
      {doing === 'remind' && <ReminderInput has={!!reminder} onDone={at => { setDoing(null); if (at !== undefined && at !== reminder?.at) onRemind(note, at); }} />}
      {doing === 'label' && (
        <div className="mt-2">
          <LabelInput start={label} labels={labels} onDone={name => { setDoing(null); if (name !== null && name !== label) void onChange(note, { label: name }); }} />
        </div>
      )}
      {doing === 'delete' && (
        <p className="mt-2 flex gap-3 text-xs">
          <span>Delete this note?</span>
          <button type="button" onClick={() => { setDoing(null); onDelete(note); }} className="text-red-500 hover:underline">Delete</button>
          <button type="button" onClick={() => setDoing(null)} className="text-zinc-400 hover:underline">Keep it</button>
        </p>
      )}
    </article>
  );
}

export function NotesList({ messages, filter, onFilter, onNew, ...doing }: { messages: TalkMessage[]; filter: NoteFilter; onFilter: (filter: NoteFilter) => void; onNew: (name: string) => void } & Doing) {
  const now = useMinute(); // a reminder can come due while this is open
  const notes = useMemo(() => notesOf(messages, now), [messages, now]);
  const labels = useMemo(() => labelsOf(notes).map(l => l.label), [notes]);
  const [about, setAbout] = useState<string | null>(null); // the note that a link opened, with those that name it
  const linked = useMemo(() => {
    const counts = new Map<string, number>();
    if (notes.some(note => note.message.content.includes('[['))) for (const note of notes) counts.set(note.message.id, namedIn(notes, note).length);
    return counts;
  }, [notes]);
  const shown = useMemo(() => {
    const note = about === null ? undefined : notes.find(n => n.message.id === about);
    return note ? [note, ...namedIn(notes, note)] : findNotes(notes, filter);
  }, [notes, filter, about]);
  useEffect(() => { setAbout(null); }, [filter]);
  const links = useMemo(() => ({
    has: (name: string) => !!noteNamed(notes, name),
    open: (name: string) => {
      const note = noteNamed(notes, name);
      if (note) setAbout(note.message.id);
      else onNew(name);
    },
  }), [notes, onNew]);
  if (notes.length === 0) return <p className="mt-8 text-center text-xs text-zinc-400">Nothing here yet. Only you can read what you write here.</p>;
  if (shown.length === 0) return <p className="mt-8 text-center text-xs text-zinc-400">{filter.text.trim() || filter.kind !== 'all' ? 'No note like that.' : filter.label === null ? 'All your notes are in the archive.' : 'No note with this label yet. The next one that you write gets it.'}</p>;
  const open = about === null ? undefined : notes.find(n => n.message.id === about);
  return (
    <NoteLinkContext.Provider value={links}>
      {open && (
        <p className="flex items-center gap-3 text-xs text-zinc-500">
          <span className="private min-w-0 flex-1 truncate">{shown.length > 1 ? `${nameOfNote(open) || 'This note'}, and the notes that name it` : nameOfNote(open)}</span>
          <button type="button" onClick={() => setAbout(null)} className="shrink-0 text-accent hover:underline">All notes</button>
        </p>
      )}
      {shown.map(note => <NoteCard key={note.message.id} note={note} now={now} named={linked.get(note.message.id) ?? 0} onNamed={() => setAbout(note.message.id)} labels={labels} onLabel={label => onFilter({ ...ALL_NOTES, label })} {...doing} />)}
    </NoteLinkContext.Provider>
  );
}
