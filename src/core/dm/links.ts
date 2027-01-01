import { withoutMarks } from '../text/simple';
import type { Note } from './notes';

// One note can name another: [[its first words]]. A note has no number that a person could type, so its first line is
// its name, without formatting and without regard to accents and capital letters.
export const MAX_NAME = 80;
const LINK = /\[\[([^[\]\n]{1,80})\]\]/;

const same = (text: string) => text.normalize('NFD').replace(/\p{M}/gu, '').replace(/\s+/g, ' ').trim().toLowerCase();

export function nameOfNote({ message }: Pick<Note, 'message'>): string {
  const line = message.content.split('\n').map(l => withoutMarks(l).replace(/^(?:-|\d+[.)]) (?:\[[ x]\] )?/, '').replace(/[[\]]/g, '').replace(/\s+/g, ' ').trim()).find(Boolean) ?? '';
  return [...line].slice(0, MAX_NAME).join('').trim();
}

// The text cut at its links, each second piece the name in one
export const cutAtNoteLinks = (text: string): string[] => text.split(LINK);
export const linksIn = (text: string): string[] => cutAtNoteLinks(text).filter((_, i) => i % 2);

// The whole name first, then one that only starts so
export function noteNamed(notes: Note[], name: string): Note | undefined {
  const wanted = same(name);
  if (!wanted) return undefined;
  return notes.find(note => same(nameOfNote(note)) === wanted) ?? notes.find(note => same(nameOfNote(note)).startsWith(wanted));
}

// The notes that name this one
export function namedIn(notes: Note[], note: Note): Note[] {
  return notes.filter(other => other !== note && linksIn(other.message.content).some(name => noteNamed(notes, name) === note));
}

// What the notes that name this one say once its text, and with it its first line, is another
export function followName(notes: Note[], id: string, content: string): { note: Note; content: string }[] {
  const note = notes.find(n => n.message.id === id);
  const name = nameOfNote({ message: { content } as Note['message'] });
  if (!note || !name || name === nameOfNote(note)) return [];
  return namedIn(notes, note).map(other => ({
    note: other,
    content: cutAtNoteLinks(other.message.content).map((piece, i) => i % 2 ? `[[${noteNamed(notes, piece) === note ? name : piece}]]` : piece).join(''),
  }));
}

// What is typed after [[ up to the cursor, or null
export function beginsLink(text: string, caret: number): string | null {
  return /\[\[([^[\]\n]{0,80})$/.exec(text.slice(0, caret))?.[1] ?? null;
}

export function suggestNames(notes: Note[], typed: string, most = 5): string[] {
  const words = same(typed).split(' ').filter(Boolean);
  const names = [...new Set(notes.map(nameOfNote).filter(Boolean))];
  return names.filter(name => words.every(word => same(name).includes(word))).slice(0, most);
}

export function putName(text: string, caret: number, name: string): { text: string; caret: number } {
  const start = text.slice(0, caret).lastIndexOf('[[');
  const before = `${text.slice(0, start)}[[${name}]]`;
  return { text: before + text.slice(caret).replace(/^\]{1,2}/, ''), caret: before.length };
}
