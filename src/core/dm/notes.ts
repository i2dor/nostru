import { pageKey } from '../pages/address';
import { exactTime } from '../time';
import { writeRumor, type Outgoing, type Rumor } from './nip17';
import { reminderIn, type Reminder } from './reminders';
import { countTasks } from './tasks';
import type { DecryptedMessage, TalkMessage } from './types';

// Notes to yourself. What puts them in order travels inside the messages, so that it is there on every computer:
// the label is the subject of the message, a pin, a reminder and the archive are reactions, and files answer the note that they belong to.

export const PIN = '📌';
export const ARCHIVED = '🗄️';
export const MAX_LABEL = 30;

export interface Note {
  message: TalkMessage;
  files: TalkMessage[];  // what was sent along with it
  label: string;         // '': none
  pins: string[];        // the reactions that pin it; none: not pinned
  archived: string[];    // the reactions that put it away; none: it is in the list
  reminder: Reminder | null;
}

export const isDue = ({ reminder }: Pick<Note, 'reminder'>, now = Date.now()) => !!reminder && reminder.at * 1000 <= now;

export const plain = (text: string) => text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
// A message that goes into the notes, with who wrote it and when, since it leaves its conversation
export const keptText = ({ content, timestamp }: Pick<TalkMessage, 'content' | 'timestamp'>, writer: string) =>
  `${writer}, ${exactTime(timestamp)}:${content.trim() ? `\n${content.trim()}` : ''}`;

export const cleanLabel = (text: string) => text.replace(/\s+/g, ' ').trim().slice(0, MAX_LABEL).trim();

// Those with a reminder that is due first, then the pinned ones, then the newest
export function notesOf(messages: TalkMessage[], now = Date.now()): Note[] {
  const ids = new Set(messages.map(m => m.id));
  const parentOf = (m: TalkMessage) => (m.file && m.about?.[0] && ids.has(m.about[0]) ? m.about[0] : null);
  const files = new Map<string, TalkMessage[]>();
  for (const m of messages) {
    const parent = parentOf(m);
    if (parent) files.set(parent, [...files.get(parent) ?? [], m]);
  }
  return messages.filter(m => !parentOf(m)).map(message => ({
    message,
    files: files.get(message.id) ?? [],
    label: cleanLabel(message.subject ?? ''),
    pins: message.reactions.filter(r => r.emoji === PIN).map(r => r.id),
    archived: message.reactions.filter(r => r.emoji === ARCHIVED).map(r => r.id),
    reminder: reminderIn(message.reactions),
  })).sort((a, b) => Number(isDue(b, now)) - Number(isDue(a, now)) || Number(b.pins.length > 0) - Number(a.pins.length > 0) || b.message.timestamp - a.message.timestamp);
}

// One name for labels that differ only in capitals or accents: the one used last
export function labelsOf(notes: Note[]): { label: string; count: number }[] {
  const found = new Map<string, { label: string; count: number; at: number }>();
  for (const { label, message } of notes) {
    if (!label) continue;
    const before = found.get(plain(label));
    const newer = !before || message.timestamp > before.at;
    found.set(plain(label), { label: newer ? label : before.label, count: (before?.count ?? 0) + 1, at: newer ? message.timestamp : before.at });
  }
  return [...found.values()].sort((a, b) => a.label.localeCompare(b.label)).map(({ label, count }) => ({ label, count }));
}

export const sameLabel = (a: string, b: string) => plain(a) === plain(b);

export type NoteKind = 'all' | 'todo' | 'links' | 'files' | 'reminders' | 'archive';
const hasLink = (text: string) => /https?:\/\/\S/i.test(text);

export function findNotes(notes: Note[], { text = '', label = null, kind = 'all' }: { text?: string; label?: string | null; kind?: NoteKind }): Note[] {
  const words = plain(text).split(/\s+/).filter(Boolean);
  return notes.filter(note => {
    // The archive stays out of the way, but a search looks there too
    if (kind === 'archive' ? !note.archived.length : note.archived.length && !words.length && !isDue(note)) return false;
    if (label !== null && !sameLabel(note.label, label)) return false;
    const files = [note.message, ...note.files].flatMap(m => m.file ?? []);
    if (kind === 'files' && !files.length) return false;
    if (kind === 'reminders' && !note.reminder) return false;
    if (kind === 'todo') {
      const { done, all } = countTasks(note.message.content);
      if (done === all) return false;
    }
    if (kind === 'links' && !hasLink(note.message.content)) return false;
    const all = plain([note.message.content, note.label, ...files.map(f => f.name ?? '')].join(' '));
    return words.every(word => all.includes(word));
  });
}

// The text cut at its links, each second piece a link
export const cutAtLinks = (text: string): string[] => text.split(/(https?:\/\/[^\s<>"]*[^\s<>".,;:!?'()[\]])/i);

// What the user wrote down about a web page, however its address is written
export function notesAbout(notes: Note[], address: string): Note[] {
  const page = pageKey(address);
  return page ? notes.filter(({ message }) => cutAtLinks(message.content).some((piece, i) => i % 2 === 1 && pageKey(piece) === page)) : [];
}

// All notes as a text that every program can open, the newest first
export function notesAsText(notes: Note[]): string {
  return [...notes].sort((a, b) => b.message.timestamp - a.message.timestamp).map(({ message, files, label, pins, archived, reminder }) => {
    const names = [message, ...files].flatMap(m => (m.file ? [`[File: ${m.file.name || m.file.type}]`] : []));
    const signs = [label && `Label: ${label}`, pins.length > 0 && 'Pinned', archived.length > 0 && 'Archived', reminder && `Reminder: ${exactTime(reminder.at)}`].filter(Boolean);
    return [[exactTime(message.timestamp), ...signs].join(' | '), message.content.trim(), ...names].filter(Boolean).join('\n');
  }).join('\n\n----------\n\n');
}

// The very same message, to send it to relays once more. null for one that another app wrote in its own way: with
// another id it would show up twice.
export function rumorOf(message: DecryptedMessage): Rumor | null {
  const answerTo = message.about?.[0];
  let out: Outgoing | null = null;
  if (message.type === 'reaction' && answerTo) out = { reaction: message.content, to: { id: answerTo, from: message.from, protocol: 'nip17' } };
  else if (!message.type) out = message.file ? { file: message.file, answerTo, subject: message.subject } : { content: message.content, answerTo, subject: message.subject };
  if (!out) return null;
  const forms = 'reaction' in out ? [out, { ...out, to: { ...out.to, file: {} as never } }] : [out]; // on a file the reaction says so
  return forms.map(form => writeRumor(form, message.people, message.from, message.timestamp)).find(rumor => rumor.id === message.id) ?? null;
}
