import { withPictures } from '../media/blossom';

export const INVITE = 'Comment on any web page with Nostru: https://github.com/i2dor/nostru';

export interface Shared { content: string; tags: string[][] }

// The same words as the comment, as a note for the people who follow the user: they can read it in any app. It names
// Nostru in a tag, which some apps show as "via Nostru", and in the text only when the user wants that.
export function shareNote(page: string, text: string, pictures: { urls: string[]; tags: string[][]; descriptions: string[] }, invite: boolean): Shared {
  const words = [text.trim(), page].filter(Boolean).join('\n\n');
  const content = withPictures(words, pictures.urls, pictures.descriptions, page);
  return { content: invite ? `${content}\n\n${INVITE}` : content, tags: [...pictures.tags, ['client', 'Nostru']] };
}
