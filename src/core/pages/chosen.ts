import { MAX_HIGHLIGHT, tidyContext } from './highlights';

// The words that the user has marked on the open page right now
export interface Chosen { text: string; context: string }

const MOST = 20_000;

// Runs inside the page, so it can use nothing from outside of it. Gives the marked words, and those around them, so that
// they can be found again where the page has them more than once.
export function chosenOnPage(most: number): [string, string] | null {
  const chosen = getSelection();
  const words = chosen?.toString().trim() ?? '';
  if (!chosen?.rangeCount || !words || words.length > most) return null;
  const start = chosen.getRangeAt(0).commonAncestorContainer;
  let block = start instanceof HTMLElement ? start : start.parentElement;
  if (block?.closest('input, textarea, [contenteditable=""], [contenteditable="true"]')) return null; // what the user writes there
  while (block?.parentElement && getComputedStyle(block).display.startsWith('inline')) block = block.parentElement;
  const all = block?.innerText ?? '';
  const at = all.indexOf(words);
  return [words, at < 0 ? '' : all.slice(Math.max(0, at - 300), at + words.length + 300).trim()];
}

export function tidyChosen(found: unknown): Chosen | null {
  if (!Array.isArray(found) || typeof found[0] !== 'string') return null;
  const text = found[0].trim();
  return /\p{L}|\p{N}/u.test(text) && text.length > 1 && text.length <= MAX_HIGHLIGHT ? { text, context: tidyContext(found[1], text) } : null;
}

export async function readChosen(tabId: number): Promise<Chosen | null> {
  try {
    const [answer] = await chrome.scripting.executeScript({ target: { tabId }, func: chosenOnPage, args: [MOST] });
    return tidyChosen(answer?.result);
  } catch {
    return null; // the page lets nobody in
  }
}
