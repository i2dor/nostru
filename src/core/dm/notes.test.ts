import { describe, expect, it } from 'vitest';
import { ARCHIVED, cleanLabel, cutAtLinks, findNotes, isDue, keptText, labelsOf, notesAbout, notesAsText, notesOf, PIN, rumorOf } from './notes';
import { readRumor, writeRumor, type Outgoing } from './nip17';
import { reminderAt } from './reminders';
import type { TalkMessage } from './types';

const note = (id: string, timestamp: number, more: Partial<TalkMessage> = {}): TalkMessage =>
  ({ id, from: 'me', people: ['me'], content: id, timestamp, protocol: 'nip17', reactions: [], ...more });
const file = { urls: ['https://a.test/x'], type: 'application/pdf', key: 'aa', nonce: 'bb', name: 'Contract.pdf' };

const notes = notesOf([
  note('old', 1, { reactions: [{ emoji: PIN, from: 'me', id: 'pin' }] }),
  note('shop', 2, { content: 'Lapte și pâine', subject: 'Cumpărături' }),
  note('link', 3, { content: 'Read https://example.com/a.', subject: 'cumparaturi' }),
  note('home', 4, { content: 'the lease', subject: ' Home ' }),
  note('paper', 5, { content: '', file, about: ['home'] }),
  note('alone', 6, { content: '', file, about: ['gone'] }),
]);
const ids = (list: typeof notes) => list.map(n => n.message.id);

describe('notes to oneself', () => {
  it('puts the pinned ones first, then the newest, and keeps files with their note', () => {
    expect(ids(notes)).toEqual(['old', 'alone', 'home', 'link', 'shop']);
    expect(notes[0].pins).toEqual(['pin']);
    expect(notes.find(n => n.message.id === 'home')?.files.map(f => f.id)).toEqual(['paper']);
  });

  it('counts the labels, and takes the same word without accents as one', () => {
    expect(labelsOf(notes)).toEqual([{ label: 'cumparaturi', count: 2 }, { label: 'Home', count: 1 }]);
    expect(cleanLabel(`  two \n words ${'x'.repeat(40)}`)).toHaveLength(30);
  });

  it('finds notes by words, label, link and name of a file', () => {
    expect(ids(findNotes(notes, { text: 'PAINE lapte' }))).toEqual(['shop']);
    expect(ids(findNotes(notes, { label: 'Cumparaturi' }))).toEqual(['link', 'shop']);
    expect(ids(findNotes(notes, { label: '' }))).toEqual(['old', 'alone']);
    expect(ids(findNotes(notes, { kind: 'links' }))).toEqual(['link']);
    expect(ids(findNotes(notes, { kind: 'files' }))).toEqual(['alone', 'home']);
    expect(ids(findNotes(notes, { text: 'contract', label: 'home' }))).toEqual(['home']);
  });

  it('says who wrote a message that goes into the notes', () => {
    expect(keptText({ content: ' See you at 5 ', timestamp: 1 }, 'Ana')).toMatch(/^Ana, .+:\nSee you at 5$/);
    expect(keptText({ content: '', timestamp: 1 }, 'Ana')).toMatch(/^Ana, [^\n]+:$/);
  });

  it('cuts a text at its links, without the full stop after them', () => {
    expect(cutAtLinks('Read https://example.com/a. Then rest')).toEqual(['Read ', 'https://example.com/a', '. Then rest']);
    expect(cutAtLinks('nothing')).toEqual(['nothing']);
  });

  it('keeps the archive out of the way until someone looks there or searches', () => {
    const put = (emoji: string) => ({ reactions: [{ emoji, from: 'me', id: emoji }] });
    const all = notesOf([
      note('away', 1, put(ARCHIVED)), note('late', 2, put(reminderAt(1_000_000_000))), note('soon', 3, put(reminderAt(9_000_000_000))),
      note('pinned', 4, put(PIN)), note('list', 5, { content: '- [ ] milk\n- [x] bread' }), note('ready', 6, { content: '- [x] bread' }),
    ]);
    expect(ids(findNotes(all, {}))).toEqual(['late', 'pinned', 'ready', 'list', 'soon']); // what is due comes first
    expect(ids(findNotes(all, { kind: 'archive' }))).toEqual(['away']);
    expect(ids(findNotes(all, { text: 'away' }))).toEqual(['away']);
    expect(ids(findNotes(all, { kind: 'reminders' }))).toEqual(['late', 'soon']);
    expect(ids(findNotes(all, { kind: 'todo' }))).toEqual(['list']);
    expect(all.filter(n => isDue(n)).map(n => n.message.id)).toEqual(['late']);
  });

  it('finds the notes about a page, however its address is written', () => {
    expect(ids(notesAbout(notes, 'https://www.example.com/a/?utm_source=x#top'))).toEqual(['link']);
    expect(notesAbout(notes, 'https://example.com/b')).toEqual([]);
    expect(notesAbout(notes, 'chrome://settings')).toEqual([]);
  });

  it('writes all notes into one text', () => {
    const text = notesAsText(notes);
    expect(text.split('----------')).toHaveLength(notes.length);
    expect(text).toContain('| Label: Home\nthe lease\n[File: Contract.pdf]');
    expect(text).toMatch(/\| Pinned\nold$/);
  });
});

describe('the very same note once more', () => {
  const ME = 'a'.repeat(64);
  const read = (out: Outgoing) => {
    const rumor = writeRumor(out, [ME], ME, 5);
    return { rumor, message: readRumor(JSON.stringify(rumor), { pubkey: ME } as never, ME)! };
  };
  const full = { ...file, key: 'ab'.repeat(32), nonce: 'cd'.repeat(12) };

  it('keeps its id, so that it does not show up twice', () => {
    for (const out of [
      { content: 'milk', subject: 'Shop' }, { file: full, answerTo: 'b'.repeat(64) },
      { reaction: PIN, to: { id: 'b'.repeat(64), from: ME, protocol: 'nip17' } }, { reaction: PIN, to: { id: 'b'.repeat(64), from: ME, protocol: 'nip17', file: full } },
    ] as Outgoing[]) {
      const { rumor, message } = read(out);
      expect(rumorOf(message)).toEqual(rumor);
    }
  });

  it('gives up on one that another app wrote in its own way', () => {
    expect(rumorOf({ ...read({ content: 'milk' }).message, id: 'f'.repeat(64) })).toBeNull();
  });
});
