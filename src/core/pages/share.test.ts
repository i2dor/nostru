import { describe, expect, it } from 'vitest';
import { INVITE, shareNote } from './share';

const PAGE = 'https://news.test/a';
const none = { urls: [], tags: [], descriptions: [] };

describe('a comment shared as a note', () => {
  it('has the words of the comment and the page, and names Nostru only in a tag', () => {
    const note = shareNote(PAGE, ' Good read ', none, false);
    expect(note).toEqual({ content: `Good read\n\n${PAGE}`, tags: [['client', 'Nostru']] });
  });

  it('has the line about Nostru at the end when the user wants it', () => {
    expect(shareNote(PAGE, 'Good read', none, true).content).toBe(`Good read\n\n${PAGE}\n\n${INVITE}`);
  });

  it('has the same pictures as the comment', () => {
    const pictures = { urls: ['https://a.test/1.jpg'], tags: [['imeta', 'url https://a.test/1.jpg']], descriptions: ['A cat'] };
    const note = shareNote(PAGE, '', pictures, false);
    expect(note.content).toBe(`A cat\n\n${PAGE}\n\nhttps://a.test/1.jpg`);
    expect(note.tags).toEqual([...pictures.tags, ['client', 'Nostru']]);
  });
});
