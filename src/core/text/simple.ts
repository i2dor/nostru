import { linesOf } from '../dm/tasks';

// Formatting in the notes to oneself. People also keep codes, file names and sums there, so this is stricter than
// Markdown: 2*3*4 and a_b_c stay as they are. It gives pieces of text and never HTML.

export interface Span { text: string; bold?: true; italic?: true; strike?: true; code?: true; href?: string }
export type Block =
  | { kind: 'text' | 'quote' | 'code' | 'line'; text: string }
  | { kind: 'heading'; text: string; level: number }
  | { kind: 'item'; text: string; sign: string; deep: number }
  | { kind: 'task'; text: string; done: boolean; task: number }; // task: its place among the tasks

const LONGEST = 2000; // letters in a line; a longer one is shown as it is, or it could take long to look through
const LINK = String.raw`https?:\/\/[^\s<>"]*[^\s<>".,;:!?'()[\]]`;
const SIGNS = new RegExp([
  String.raw`\x60([^\x60]+)\x60`,
  String.raw`\[([^\]]+)\]\((https?:\/\/[^\s()]+)\)`,
  `(${LINK})`,
  String.raw`(?<![\p{L}\p{N}*])\*\*(?=[^\s*])(.+?)(?<=[^\s*])\*\*(?![\p{L}\p{N}*])`,
  String.raw`(?<![\p{L}\p{N}~])~~(?=[^\s~])(.+?)(?<=[^\s~])~~(?![\p{L}\p{N}~])`,
  String.raw`(?<![\p{L}\p{N}_*])([_*])(?=[^\s_*])(.+?)(?<=[^\s_*])\7(?![\p{L}\p{N}_*])`,
].join('|'), 'giu');
const ONLY_LINKS = new RegExp(`(${LINK})`, 'gi');

export function spansOf(text: string, look: Omit<Span, 'text'> = {}): Span[] {
  const out: Span[] = [];
  const put = (piece: string, more: Omit<Span, 'text'> = {}) => { if (piece) out.push({ text: piece, ...look, ...more }); };
  let at = 0;
  const plain = text.length > LONGEST;
  for (const found of text.matchAll(plain ? ONLY_LINKS : SIGNS)) {
    put(text.slice(at, found.index));
    at = found.index + found[0].length;
    if (plain) { put(found[0], { href: found[0] }); continue; }
    const [whole, code, words, address, bare, bold, strike, , italic] = found;
    if (code) put(code, { code: true });
    else if (words) put(words, { href: address });
    else if (bare) put(whole, { href: bare });
    else if (bold) out.push(...spansOf(bold, { ...look, bold: true }));
    else if (strike) out.push(...spansOf(strike, { ...look, strike: true }));
    else if (italic) out.push(...spansOf(italic, { ...look, italic: true }));
  }
  put(text.slice(at));
  return out;
}

const FENCE = /^\s*```/;

export function blocksOf(text: string): Block[] {
  const lines = text.split('\n');
  const tasks = linesOf(text);
  const out: Block[] = [];
  let task = -1;
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (FENCE.test(line)) {
      const end = lines.findIndex((l, j) => j > i && FENCE.test(l));
      if (end > 0) {
        out.push({ kind: 'code', text: lines.slice(i + 1, end).join('\n') });
        task += tasks.slice(i, end + 1).filter(t => t.done !== null).length; // counted there too, see tick()
        i = end;
        continue;
      }
    }
    const { done, text: words } = tasks[i];
    const heading = /^(#{1,6}) +(\S.*)$/.exec(line);
    const item = /^(\s*)([-*+•]|\d{1,9}[.)]) +(\S.*)$/.exec(line);
    const quote = /^> ?(.*)$/.exec(line);
    if (done !== null) out.push({ kind: 'task', text: words, done, task: ++task });
    else if (heading) out.push({ kind: 'heading', level: heading[1].length, text: heading[2] });
    else if (/^\s*(?:-{3,}|\*{3,}|_{3,})\s*$/.test(line)) out.push({ kind: 'line', text: '' });
    else if (item) out.push({ kind: 'item', sign: /\d/.test(item[2]) ? item[2] : '•', deep: Math.min(3, Math.floor(item[1].replace(/\t/g, '  ').length / 2)), text: item[3] });
    else if (quote) out.push({ kind: 'quote', text: quote[1] });
    else out.push({ kind: 'text', text: line });
  }
  return out;
}

// For a short post, which has no formatting on Nostr
export function withoutMarks(text: string): string {
  const words = (line: string) => spansOf(line).map(span => (span.href && span.href !== span.text ? `${span.text} (${span.href})` : span.text)).join('');
  return blocksOf(text).map(block => {
    if (block.kind === 'code') return block.text;
    if (block.kind === 'line') return '';
    if (block.kind === 'item') return `${'  '.repeat(block.deep)}${block.sign === '•' ? '-' : block.sign} ${words(block.text)}`;
    if (block.kind === 'task') return `- [${block.done ? 'x' : ' '}] ${words(block.text)}`;
    return words(block.text);
  }).join('\n').trim();
}
