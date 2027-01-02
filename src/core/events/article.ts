import { marked } from 'marked';
import { sanitizeHtml } from '../sanitize';

marked.setOptions({ breaks: true });

const LONGEST = 300_000;
const DEEPEST = 40;             // quotes in quotes, lists in lists
const WORK = 10_000_000;        // the time for one paragraph grows with the square of its signs

const NESTED = new RegExp(`^[ \\t]*(?:>[ \\t]*|(?:[-*+]|\\d{1,9}[.)])[ \\t]+){${DEEPEST},}`, 'm');
const INDENTED = new RegExp(`^[ \\t]{${DEEPEST * 4},}\\S`, 'm');

// A text made to keep the browser busy, or to be nested deeper than it can follow
export function isTooHeavy(content: string): boolean {
  if (content.length > LONGEST || NESTED.test(content) || INDENTED.test(content)) return true;
  let work = 0;
  let signs = 0;
  let letters = 0;
  let gap = 0;       // spaces, tabs and line breaks in a row, which are searched again and again too
  let odd = false;   // other kinds of spaces among them, of which a row takes far longer still
  let blank = false; // only spaces since the last line break
  const endOfParagraph = () => { work += 3 * signs * signs + (letters * letters) / 150; signs = 0; letters = 0; };
  const endOfGap = () => { work += odd ? gap ** 3 / 50 : gap * gap; gap = 0; odd = false; };
  for (const letter of content) {
    letters++;
    if (/[^\S \t\n\r]/.test(letter)) {
      gap++;
      odd = true;
      continue;
    }
    if (letter === ' ' || letter === '\t' || letter === '\n' || letter === '\r') {
      gap++;
      if (letter !== '\n') continue;
      if (blank) endOfParagraph();
      blank = true;
      continue;
    }
    if (gap) endOfGap();
    blank = false;
    if ('*_~[!'.includes(letter)) signs++;
  }
  endOfGap();
  endOfParagraph();
  return work > WORK;
}

// null: it is shown as the plain text it is
export function articleHtml(content: string): string | null {
  if (isTooHeavy(content)) return null;
  try {
    const result = marked.parse(content);
    return typeof result === 'string' ? sanitizeHtml(result) : null;
  } catch {
    return null;
  }
}

export const plainArticle = (content: string) => (content.length > LONGEST ? `${content.slice(0, LONGEST)}...` : content);
