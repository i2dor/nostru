import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { IconAlarm, IconArchive, IconArchiveOff, IconCheck, IconCopy, IconDots, IconEdit, IconPencil, IconPin, IconPinnedOff, IconPlus, IconSearch, IconTag, IconTrash } from '@tabler/icons-react';
import { cleanLabel, cutAtLinks, findNotes, isDue, labelsOf, MAX_LABEL, notesAsText, notesOf, sameLabel, type Note, type NoteKind } from '../../core/dm/notes';
import { forField, fromField, reminderChoices } from '../../core/dm/reminders';
import { countTasks, enterInTasks, linesOf, tick, withoutEmptyTasks } from '../../core/dm/tasks';
import { readShared } from '../../core/dm/shared';
import type { TalkMessage } from '../../core/dm/types';
import { exactTime, relativeTime } from '../../core/time';
import { SentFileView } from './SentFileView';
import { SharedItems } from './SharedItems';
import { useMinute } from './reminders';

const LONG = 400; // letters; longer notes open with a click
const MOST_LINES = 10; // of a checklist
const fieldClass = 'min-w-0 px-2 py-1 text-xs rounded border border-zinc-200 dark:border-zinc-700 bg-transparent focus:outline-none focus:ring-1 focus:ring-accent';
const chipClass = (on: boolean) => `shrink-0 max-w-[12rem] truncate px-2.5 py-1 rounded-full text-xs transition-colors ${
  on ? 'bg-accent text-white' : 'bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300 hover:text-accent'}`;
const KINDS: { kind: NoteKind; name: string }[] = [
  { kind: 'todo', name: 'To do' }, { kind: 'reminders', name: 'Reminders' }, { kind: 'links', name: 'Links' }, { kind: 'files', name: 'Files' }, { kind: 'archive', name: 'Archive' },
];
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

const withLinks = (text: string) => cutAtLinks(text).map((piece, i) => (
  i % 2 ? <a key={i} href={piece} target="_blank" rel="noopener noreferrer" className="text-accent hover:underline break-all">{piece}</a> : piece
));

function NoteText({ text, onTick }: { text: string; onTick?: (task: number) => void }) { // without onTick: nobody can tick here
  const [whole, setWhole] = useState(false);
  const lines = linesOf(text);
  const { done, all } = countTasks(text);
  const long = all ? lines.length > MOST_LINES + 2 : text.length > LONG || lines.length > 8;
  return (
    <>
      {all ? (
        <div className="text-sm leading-relaxed break-words">
          {(long && !whole ? lines.slice(0, MOST_LINES) : lines).map((line, i) => (line.done === null
            ? <p key={i} className="min-h-[1em] whitespace-pre-wrap">{withLinks(line.text)}</p>
            : (
              <div key={i} className="flex items-start gap-2">
                <input type="checkbox" checked={line.done} disabled={!onTick} onChange={() => onTick?.(lines.slice(0, i).filter(l => l.done !== null).length)} aria-label={line.text} className="mt-1.5 accent-accent shrink-0" />
                <span className={`flex-1 min-w-0 ${line.done ? 'line-through text-zinc-400' : ''}`}>{withLinks(line.text)}</span>
              </div>
            )))}
          <p className="mt-0.5 text-xs text-zinc-400">{done} of {all} done</p>
        </div>
      ) : (
        <p className={`text-sm leading-relaxed whitespace-pre-wrap break-words ${long && !whole ? 'line-clamp-6' : ''}`}>{withLinks(text)}</p>
      )}
      {long && <button type="button" onClick={() => setWhole(w => !w)} className="text-xs text-accent hover:underline">{whole ? 'Show less' : 'Show all'}</button>}
    </>
  );
}

function ReminderInput({ has, onDone }: { has: boolean; onDone: (at: number | null | undefined) => void }) { // null: none any more; undefined: as it was
  const choices = useMemo(() => reminderChoices(), []);
  const [value, setValue] = useState(() => forField(choices.at(-2)!.at));
  const at = fromField(value);
  return (
    <div className="mt-2 space-y-1.5 text-xs">
      <p className="flex flex-wrap gap-1.5">
        {choices.map(({ name, at: when }) => <button key={name} type="button" onClick={() => onDone(when)} title={exactTime(when)} className={chipClass(false)}>{name}</button>)}
      </p>
      <form onSubmit={e => { e.preventDefault(); if (at) onDone(at); }} className="flex flex-wrap items-center gap-2">
        <input type="datetime-local" value={value} onChange={e => setValue(e.target.value)} aria-label="Day and time" className={fieldClass} />
        <button type="submit" disabled={!at} className="text-accent hover:underline disabled:opacity-40">Set</button>
        {has && <button type="button" onClick={() => onDone(null)} className="text-red-500 hover:underline">No reminder</button>}
        <button type="button" onClick={() => onDone(undefined)} className="text-zinc-400 hover:underline">Cancel</button>
      </form>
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
  onChange: (note: Note, change: { content?: string; label?: string }) => Promise<void>;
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

function NoteCard({ note, now, labels, onLabel, busy, onPin, onArchive, onRemind, onPost, onChange, onDelete }: { note: Note; now: number; labels: string[]; onLabel: (label: string) => void } & Doing) {
  const { message, files, label, pins, archived, reminder } = note;
  const [doing, setDoing] = useState<'edit' | 'label' | 'delete' | 'remind' | null>(null);
  const [text, setText] = useState('');
  const [copied, setCopied] = useState(false);
  // Ticks write the note again, so everything else waits until they went out
  const { content, ticking, onTick } = useTicks(note, busy || doing !== null, onChange);
  const { words, items } = readShared(content);
  const due = isDue(note, now);
  const pinned = pins.length > 0;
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
          {message.content && <Tool disabled={ticking} label="Copy" onClick={copy}>{copied ? <IconCheck size={14} className="text-green-500" /> : <IconCopy size={14} />}</Tool>}
          {message.content && onPost && <Tool disabled={ticking} label="Write a post with it" onClick={() => onPost(message.content)}><IconEdit size={14} /></Tool>}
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
      {doing === 'edit' ? (
        <div className="space-y-1.5">
          <textarea autoFocus value={text} onChange={e => setText(e.target.value)} rows={Math.min(12, text.split('\n').length + 2)} aria-label="Text of the note"
            onKeyDown={e => {
              if (continuesTasks(e, text, setText)) return;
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

export function NotesList({ messages, filter, onFilter, ...doing }: { messages: TalkMessage[]; filter: NoteFilter; onFilter: (filter: NoteFilter) => void } & Doing) {
  const now = useMinute(); // a reminder can come due while this is open
  const notes = useMemo(() => notesOf(messages, now), [messages, now]);
  const labels = useMemo(() => labelsOf(notes).map(l => l.label), [notes]);
  const shown = useMemo(() => findNotes(notes, filter), [notes, filter]);
  if (notes.length === 0) return <p className="mt-8 text-center text-xs text-zinc-400">Nothing here yet. Only you can read what you write here.</p>;
  if (shown.length === 0) return <p className="mt-8 text-center text-xs text-zinc-400">{filter.text.trim() || filter.kind !== 'all' ? 'No note like that.' : filter.label === null ? 'All your notes are in the archive.' : 'No note with this label yet. The next one that you write gets it.'}</p>;
  return <>{shown.map(note => <NoteCard key={note.message.id} note={note} now={now} labels={labels} onLabel={label => onFilter({ ...ALL_NOTES, label })} {...doing} />)}</>;
}
