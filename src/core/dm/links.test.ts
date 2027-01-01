import { describe, expect, it } from 'vitest';
import { beginsLink, cutAtNoteLinks, namedIn, nameOfNote, noteNamed, putName, suggestNames } from './links';
import { notesOf } from './notes';
import type { TalkMessage } from './types';

const note = (id: string, timestamp: number, content: string): TalkMessage => ({ id, from: 'me', people: ['me'], content, timestamp, protocol: 'nip17', reactions: [] });
const notes = notesOf([
  note('trip', 1, '# Vacanță la **mare**\nbilete'),
  note('list', 2, '- [ ] passport\n- [ ] money, see [[vacanta la mare]]'),
  note('shop', 3, 'Shopping\nfor [[Vacanță]] and [[nothing]]'),
]);
const byId = (id: string) => notes.find(n => n.message.id === id)!;

describe('notes that name each other', () => {
  it('are called by their first line, without its signs', () => {
    expect(notes.map(nameOfNote)).toEqual(['Shopping', 'passport', 'Vacanță la mare']);
    expect(nameOfNote({ message: note('x', 1, `\n\n${'a'.repeat(200)}`) })).toHaveLength(80);
  });

  it('are found by the whole name or by how it starts', () => {
    expect(noteNamed(notes, 'VACANTA la mare')).toBe(byId('trip'));
    expect(noteNamed(notes, 'vaca')).toBe(byId('trip'));
    expect(noteNamed(notes, 'nothing')).toBeUndefined();
    expect(namedIn(notes, byId('trip')).map(n => n.message.id)).toEqual(['shop', 'list']);
    expect(namedIn(notes, byId('shop'))).toEqual([]);
    expect(cutAtNoteLinks('a [[b]] c [[]] [d]')).toEqual(['a ', 'b', ' c [[]] [d]']);
  });

  it('are offered while one types, and the name takes the place of what was typed', () => {
    expect(beginsLink('see [[vac', 9)).toBe('vac');
    expect(beginsLink('see [[vac]] x', 13)).toBeNull();
    expect(suggestNames(notes, 'mar vac')).toEqual(['Vacanță la mare']);
    expect(suggestNames(notes, '')).toHaveLength(3);
    expect(putName('see [[vac]] now', 9, 'Vacanță la mare')).toEqual({ text: 'see [[Vacanță la mare]] now', caret: 23 });
  });
});
