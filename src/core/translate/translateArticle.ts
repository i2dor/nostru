import { sanitizeHtml } from '../sanitize';
import { lettersIn, remembered, translateAround, type Translate } from './translate';

const KEEP = 'pre, code, kbd, samp, script, style, math, svg';

// A page that was laid out already: its words change, and everything around them stays. Code is no language that people speak.
export async function translateLaidOut(html: string, say: (words: string) => Promise<string>, onPart: (part: number) => void = () => {}): Promise<string> {
  const page = new DOMParser().parseFromString(html, 'text/html');
  const walker = page.createTreeWalker(page.body, NodeFilter.SHOW_TEXT);
  const texts: Text[] = [];
  while (walker.nextNode()) {
    const text = walker.currentNode as Text;
    if (lettersIn(text.data) > 0 && !text.parentElement?.closest(KEEP)) texts.push(text);
  }
  for (const [i, text] of texts.entries()) {
    const result = await translateAround(text.data, say);
    // Before or after bold words or a link, the space between them belongs to this text
    text.data = (/^\s/.exec(text.data)?.[0] ?? '') + result.trim() + (/\s$/.exec(text.data)?.[0] ?? '');
    onPart((i + 1) / texts.length);
  }
  return page.body.innerHTML;
}

// The title, then the text as it is laid out
const BETWEEN = '\u0000';
export const asArticle = (title: string, html: string) => `${title}${BETWEEN}${html}`;
export const readArticle = (both: string): { title: string; html: string } => {
  const at = both.indexOf(BETWEEN);
  return { title: both.slice(0, at), html: both.slice(at + 1) };
};
export const translateArticle: Translate = remembered(async (both, say, onPart) => {
  const { title, html } = readArticle(both);
  return asArticle(await translateAround(title, say), sanitizeHtml(await translateLaidOut(html, say, onPart)));
});
