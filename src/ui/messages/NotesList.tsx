import { useId, useMemo, useState, type ReactNode } from 'react';
import { IconCheck, IconCopy, IconPencil, IconPin, IconPinnedOff, IconPlus, IconSearch, IconTag, IconTrash } from '@tabler/icons-react';
import { cleanLabel, cutAtLinks, findNotes, labelsOf, MAX_LABEL, notesOf, sameLabel, type Note, type NoteKind } from '../../core/dm/notes';
import { readShared } from '../../core/dm/shared';
import type { TalkMessage } from '../../core/dm/types';
import { exactTime, relativeTime } from '../../core/time';
import { SentFileView } from './SentFileView';
import { SharedItems } from './SharedItems';

const LONG = 400; // letters; longer notes open with a click
const fieldClass = 'min-w-0 px-2 py-1 text-xs rounded border border-zinc-200 dark:border-zinc-700 bg-transparent focus:outline-none focus:ring-1 focus:ring-accent';
const chipClass = (on: boolean) => `shrink-0 max-w-[12rem] truncate px-2.5 py-1 rounded-full text-xs transition-colors ${
  on ? 'bg-accent text-white' : 'bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300 hover:text-accent'}`;
const KINDS: { kind: NoteKind; name: string }[] = [{ kind: 'links', name: 'Links' }, { kind: 'files', name: 'Files' }];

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

// What to look for, and the labels. The label that is chosen here is also the one that a new note gets.
export function NotesBar({ messages, filter, onFilter }: { messages: TalkMessage[]; filter: NoteFilter; onFilter: (filter: NoteFilter) => void }) {
  const [adding, setAdding] = useState(false);
  const labels = useMemo(() => labelsOf(notesOf(messages)), [messages]);
  const { text, label, kind } = filter;
  const isNew = !!label && !labels.some(l => sameLabel(l.label, label));
  return (
    <div className="mt-2 space-y-2">
      <div className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-zinc-100 dark:bg-zinc-800">
        <IconSearch size={14} className="text-zinc-400 shrink-0" />
        <input value={text} onChange={e => onFilter({ ...filter, text: e.target.value })} placeholder="Find a note..." aria-label="Find a note"
          className="flex-1 min-w-0 text-sm bg-transparent focus:outline-none placeholder:text-zinc-400" />
      </div>
      <div className="flex flex-wrap items-center gap-1.5">
        <button type="button" aria-pressed={label === null && kind === 'all'} onClick={() => onFilter({ ...filter, label: null, kind: 'all' })} className={chipClass(label === null && kind === 'all')}>All</button>
        {KINDS.map(({ kind: k, name }) => (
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

function NoteText({ text }: { text: string }) {
  const [whole, setWhole] = useState(false);
  const long = text.length > LONG || text.split('\n').length > 8;
  return (
    <>
      <p className={`text-sm leading-relaxed whitespace-pre-wrap break-words ${long && !whole ? 'line-clamp-6' : ''}`}>
        {cutAtLinks(text).map((piece, i) => (i % 2 ? <a key={i} href={piece} target="_blank" rel="noopener noreferrer" className="text-accent hover:underline break-all">{piece}</a> : piece))}
      </p>
      {long && <button type="button" onClick={() => setWhole(w => !w)} className="text-xs text-accent hover:underline">{whole ? 'Show less' : 'Show all'}</button>}
    </>
  );
}

function Tool({ label, onClick, children }: { label: string; onClick: () => void; children: ReactNode }) {
  return (
    <button type="button" onClick={onClick} aria-label={label} title={label} className="p-1 rounded text-zinc-400 hover:text-accent hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors">
      {children}
    </button>
  );
}

interface Doing {
  busy: boolean;
  onPin: (note: Note) => void;
  onChange: (note: Note, change: { content?: string; label?: string }) => void;
  onDelete: (note: Note) => void;
}

function NoteCard({ note, labels, onLabel, busy, onPin, onChange, onDelete }: { note: Note; labels: string[]; onLabel: (label: string) => void } & Doing) {
  const { message, files, label, pins } = note;
  const [doing, setDoing] = useState<'edit' | 'label' | 'delete' | null>(null);
  const [text, setText] = useState('');
  const [copied, setCopied] = useState(false);
  const { words, items } = readShared(message.content);
  const pinned = pins.length > 0;
  const save = () => {
    setDoing(null);
    if (text.trim() && text.trim() !== message.content) onChange(note, { content: text.trim() });
  };
  const copy = () => {
    void navigator.clipboard.writeText(message.content).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    });
  };
  return (
    <article className={`group rounded-xl border px-3 py-2.5 ${pinned ? 'border-accent/50' : 'border-zinc-200 dark:border-zinc-700'} ${busy ? 'opacity-70' : ''}`}>
      <div className="flex items-center gap-2 mb-1 text-[11px] text-zinc-400">
        {pinned && <IconPin size={12} className="text-accent shrink-0" />}
        <span title={exactTime(message.timestamp)} className="shrink-0">{relativeTime(message.timestamp)}</span>
        {label && <button type="button" onClick={() => onLabel(label)} className="min-w-0 truncate px-1.5 py-0.5 rounded-full bg-accent/10 text-accent dark:text-accent-light">{label}</button>}
        <span className="flex-1" />
        <span className="flex shrink-0 opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition-opacity">
          <Tool label={pinned ? 'Unpin' : 'Pin to the top'} onClick={() => onPin(note)}>{pinned ? <IconPinnedOff size={14} /> : <IconPin size={14} />}</Tool>
          <Tool label="Change the label" onClick={() => setDoing('label')}><IconTag size={14} /></Tool>
          {message.content && <Tool label="Change the text" onClick={() => { setText(message.content); setDoing('edit'); }}><IconPencil size={14} /></Tool>}
          {message.content && <Tool label="Copy" onClick={copy}>{copied ? <IconCheck size={14} className="text-green-500" /> : <IconCopy size={14} />}</Tool>}
          <Tool label="Delete" onClick={() => setDoing('delete')}><IconTrash size={14} /></Tool>
        </span>
      </div>
      {doing === 'edit' ? (
        <div className="space-y-1.5">
          <textarea autoFocus value={text} onChange={e => setText(e.target.value)} rows={Math.min(12, text.split('\n').length + 2)} aria-label="Text of the note"
            onKeyDown={e => {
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
          {words && <NoteText text={words} />}
          {items.length > 0 && <SharedItems items={items} trusted />}
          {[message, ...files].map(m => m.file && <SentFileView key={m.id} file={m.file} trusted />)}
        </div>
      )}
      {doing === 'label' && (
        <div className="mt-2">
          <LabelInput start={label} labels={labels} onDone={name => { setDoing(null); if (name !== null && name !== label) onChange(note, { label: name }); }} />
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
  const notes = useMemo(() => notesOf(messages), [messages]);
  const labels = useMemo(() => labelsOf(notes).map(l => l.label), [notes]);
  const shown = useMemo(() => findNotes(notes, filter), [notes, filter]);
  if (notes.length === 0) return <p className="mt-8 text-center text-xs text-zinc-400">Nothing here yet. Only you can read what you write here.</p>;
  if (shown.length === 0) return <p className="mt-8 text-center text-xs text-zinc-400">{filter.text.trim() || filter.kind !== 'all' ? 'No note like that.' : 'No note with this label yet. The next one that you write gets it.'}</p>;
  return <>{shown.map(note => <NoteCard key={note.message.id} note={note} labels={labels} onLabel={label => onFilter({ ...ALL_NOTES, label })} {...doing} />)}</>;
}
