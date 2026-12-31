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
  let blank = false; // only spaces since the last line break
  for (const letter of content) {
    if (letter === '\n') {
      if (blank) { work += signs * signs; signs = 0; }
      blank = true;
    } else if (letter === '*' || letter === '_' || letter === '~' || letter === '[') { signs++; blank = false; }
    else if (letter !== ' ' && letter !== '\t' && letter !== '\r') blank = false;
  }
  return work + signs * signs > WORK;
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
