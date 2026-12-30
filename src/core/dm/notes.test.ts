import { describe, expect, it } from 'vitest';
import { cleanLabel, cutAtLinks, findNotes, keptText, labelsOf, notesOf, PIN } from './notes';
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
});
