import { exactTime } from '../time';
import type { TalkMessage } from './types';

// Notes to yourself. What puts them in order travels inside the messages, so that it is there on every computer:
// the label is the subject of the message, a pin is a reaction, and files answer the note that they belong to.

export const PIN = '📌';
export const MAX_LABEL = 30;

export interface Note {
  message: TalkMessage;
  files: TalkMessage[];  // what was sent along with it
  label: string;         // '': none
  pins: string[];        // the reactions that pin it; none: not pinned
}

const plain = (text: string) => text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
// A message that goes into the notes, with who wrote it and when, since it leaves its conversation
export const keptText = ({ content, timestamp }: Pick<TalkMessage, 'content' | 'timestamp'>, writer: string) =>
  `${writer}, ${exactTime(timestamp)}:${content.trim() ? `\n${content.trim()}` : ''}`;

export const cleanLabel = (text: string) => text.replace(/\s+/g, ' ').trim().slice(0, MAX_LABEL).trim();

// The pinned ones first, then the newest
export function notesOf(messages: TalkMessage[]): Note[] {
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
  })).sort((a, b) => Number(b.pins.length > 0) - Number(a.pins.length > 0) || b.message.timestamp - a.message.timestamp);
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

export type NoteKind = 'all' | 'links' | 'files';
const hasLink = (text: string) => /https?:\/\/\S/i.test(text);

export function findNotes(notes: Note[], { text = '', label = null, kind = 'all' }: { text?: string; label?: string | null; kind?: NoteKind }): Note[] {
  const words = plain(text).split(/\s+/).filter(Boolean);
  return notes.filter(note => {
    if (label !== null && !sameLabel(note.label, label)) return false;
    const files = [note.message, ...note.files].flatMap(m => m.file ?? []);
    if (kind === 'files' && !files.length) return false;
    if (kind === 'links' && !hasLink(note.message.content)) return false;
    const all = plain([note.message.content, note.label, ...files.map(f => f.name ?? '')].join(' '));
    return words.every(word => all.includes(word));
  });
}

// The text cut at its links, each second piece a link
export const cutAtLinks = (text: string): string[] => text.split(/(https?:\/\/[^\s<>"]*[^\s<>".,;:!?'()[\]])/i);
