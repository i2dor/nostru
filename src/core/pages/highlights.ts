import type { NostrEvent } from 'nostr-tools';
import { pageKey } from './address';
import { pageOf } from './comments';

// Words that someone marked on a web page (NIP-84)
export const HIGHLIGHT_KIND = 9802;
export const MAX_HIGHLIGHT = 5000;
const MAX_CONTEXT = 1500;
const MAX_MARKS = 100;

export interface Passage { text: string; page: string; context?: string }
export interface Mark { id: string; text: string; context: string }

type Highlight = Pick<NostrEvent, 'id' | 'pubkey' | 'kind' | 'created_at' | 'tags' | 'content'>;
const first = (event: { tags: string[][] }, name: string) => event.tags.find(t => t[0] === name)?.[1] ?? '';

export function highlightTags({ text, page, context }: Passage, comment: string): string[][] {
  const around = context?.trim();
  return [
    ['r', page, 'source'],
    ...(around && around !== text.trim() ? [['context', around]] : []),
    ...(comment.trim() ? [['comment', comment.trim()]] : []),
  ];
}

export const commentOf = (event: { tags: string[][] }): string => first(event, 'comment');

// What the marks are on one page, for these people
export function marksOn(events: Highlight[], address: string | undefined, people: Set<string>): Mark[] {
  const key = pageKey(address);
  if (!key) return [];
  return events
    .filter(event => event.kind === HIGHLIGHT_KIND && people.has(event.pubkey) && pageKey(pageOf(event) ?? undefined) === key)
    .slice(0, MAX_MARKS)
    .map(markOf);
}

export function markOf(event: Pick<Highlight, 'id' | 'content' | 'tags'>): Mark {
  return { id: event.id, text: event.content, context: first(event, 'context').slice(0, 10_000) };
}

// Runs inside the page, so it can use nothing from outside of it. Gives the words around the marked ones, so that they
// can be found again where the page has them more than once.
export function wordsAround(): string {
  const chosen = getSelection();
  const words = chosen?.toString().trim() ?? '';
  if (!chosen?.rangeCount || !words) return '';
  const start = chosen.getRangeAt(0).commonAncestorContainer;
  let block = start instanceof HTMLElement ? start : start.parentElement;
  while (block?.parentElement && getComputedStyle(block).display.startsWith('inline')) block = block.parentElement;
  const all = block?.innerText ?? '';
  const at = all.indexOf(words);
  return at < 0 ? '' : all.slice(Math.max(0, at - 300), at + words.length + 300).trim();
}

export function tidyContext(found: unknown, text: string): string {
  const context = typeof found === 'string' ? found.trim() : '';
  return context === text.trim() ? '' : context.slice(0, MAX_CONTEXT + text.length);
}

export const MARK_STYLE = '::highlight(nostru){background-color:rgba(124,58,237,.28)}::highlight(nostru-now){background-color:rgba(124,58,237,.6)}';

// Runs inside the page, so it can use nothing from outside of it. Colors the words without changing the page: Chrome
// paints them on top. With `show`, scrolls to that mark, and answers whether the page still has it. Spaces and capitals
// do not count, since they differ between what a page holds and what it shows.
export function paintMarks(marks: Mark[], show: string): boolean {
  const painted = (CSS as unknown as { highlights?: Map<string, unknown> }).highlights;
  const Paint = (globalThis as unknown as { Highlight?: new (...ranges: Range[]) => unknown }).Highlight;
  if (!painted || !Paint) return false;
  const here = location.href;
  const SKIPPED = /[\s\u00ad\u200b-\u200d\u2060\ufeff]/;
  const bare = (words: string) => {
    const joined = words.split(SKIPPED).join('');
    const small = joined.toLowerCase();
    return small.length === joined.length ? small : joined;
  };

  const paint = (): { missing: boolean; shown: Range | null } => {
    const nodes: Text[] = [];
    const starts: number[] = [];
    const parts: string[] = [];
    let length = 0;
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT, node => (
      /^(?:SCRIPT|STYLE|NOSCRIPT|TEMPLATE|TEXTAREA)$/.test(node.nodeName) ? NodeFilter.FILTER_REJECT
        : node.nodeType === 3 ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_SKIP));
    while (walker.nextNode() && length < 3_000_000) {
      const node = walker.currentNode as Text;
      const words = bare(node.data);
      if (!words) continue;
      nodes.push(node);
      starts.push(length);
      parts.push(words);
      length += words.length;
    }
    const all = parts.join('');

    // The place in the page of one letter of `all`
    const place = (at: number): [Text, number] => {
      let low = 0;
      let high = starts.length - 1;
      while (low < high) {
        const middle = Math.ceil((low + high) / 2);
        if (starts[middle] <= at) low = middle;
        else high = middle - 1;
      }
      let left = at - starts[low];
      const { data } = nodes[low];
      let offset = 0;
      for (; offset < data.length; offset++) if (!SKIPPED.test(data[offset]) && left-- === 0) break;
      return [nodes[low], offset];
    };
    const find = (mark: Mark): Range | null => {
      const words = bare(mark.text);
      if (!words) return null;
      const around = bare(mark.context);
      const inside = around ? around.indexOf(words) : -1;
      const near = inside < 0 ? -1 : all.indexOf(around);
      const places = near < 0 ? [] : [near + inside];
      for (let at = all.indexOf(words); at >= 0 && places.length < 20; at = all.indexOf(words, at + 1)) places.push(at);
      let hidden: Range | null = null;
      for (const at of places) {
        const range = document.createRange();
        const [end, last] = place(at + words.length - 1);
        range.setStart(...place(at));
        range.setEnd(end, last + 1);
        if (range.getClientRects().length > 0) return range;
        hidden ??= range;
      }
      return hidden;
    };

    const ranges: Range[] = [];
    let shown: Range | null = null;
    for (const mark of marks) {
      const range = find(mark);
      if (!range) continue;
      if (mark.id === show) shown = range;
      else ranges.push(range);
    }
    painted.set('nostru', new Paint(...ranges));
    if (shown) painted.set('nostru-now', new Paint(shown));
    else if (show) painted.delete('nostru-now');
    return { missing: ranges.length + (shown ? 1 : 0) < marks.length, shown };
  };

  const { missing, shown } = paint();
  shown?.startContainer.parentElement?.scrollIntoView({ block: 'center', behavior: 'smooth' });
  // Many pages put their text in a little later
  if (missing && !show) for (const later of [1500, 4000]) setTimeout(() => { if (location.href === here) paint(); }, later);
  return !!shown;
}
