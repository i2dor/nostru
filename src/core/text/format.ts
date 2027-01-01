// The buttons above a text with formatting. The text stays plain: what they put in are the signs of Markdown.
// No React in here.

export interface Selected { text: string; start: number; end: number }
export type Format = 'bold' | 'italic' | 'strike' | 'code' | 'heading' | 'small-heading' | 'list' | 'numbers' | 'quote' | 'link' | 'line';

const MARKS: Partial<Record<Format, string>> = { bold: '**', italic: '_', strike: '~~', code: '`' };
const STARTS: Partial<Record<Format, RegExp>> = {
  heading: /^## /, 'small-heading': /^### /, list: /^[-*+] (?!\[[ xX]\])/, numbers: /^\d{1,9}[.)] /, quote: /^> ?/,
};
const ANY_START = /^(?:#{1,6} |[-*+] (?!\[[ xX]\])|\d{1,9}[.)] )/;

// On again takes it off
function wrap({ text, start, end }: Selected, mark: string): Selected {
  while (start < end && /\s/.test(text[start])) start++;
  while (end > start && /\s/.test(text[end - 1])) end--;
  const size = mark.length;
  const inside = text.slice(start, end);
  if (text.slice(start - size, start) === mark && text.slice(end, end + size) === mark && start >= size) {
    return { text: text.slice(0, start - size) + inside + text.slice(end + size), start: start - size, end: end - size };
  }
  if (inside.length > 2 * size && inside.startsWith(mark) && inside.endsWith(mark)) {
    return { text: text.slice(0, start) + inside.slice(size, -size) + text.slice(end), start, end: end - 2 * size };
  }
  return { text: text.slice(0, start) + mark + inside + mark + text.slice(end), start: start + size, end: end + size };
}

// Signs inside a line do not work across lines, so each line gets its own
function wrapLines(selected: Selected, mark: string): Selected {
  const { text, start, end } = selected;
  if (!text.slice(start, end).includes('\n')) return wrap(selected, mark);
  const lines = text.slice(start, end).split('\n');
  const has = (line: string) => { const t = line.trim(); return t.length > 2 * mark.length && t.startsWith(mark) && t.endsWith(mark); };
  const all = lines.filter(line => line.trim()).every(has);
  const changed = lines.map(line => {
    if (!line.trim() || (!all && has(line))) return line;
    const from = line.length - line.trimStart().length;
    return wrap({ text: line, start: from, end: line.trimEnd().length }, mark).text;
  }).join('\n');
  return { text: text.slice(0, start) + changed + text.slice(end), start, end: start + changed.length };
}

function startLines({ text, start, end }: Selected, format: Format): Selected {
  const from = text.lastIndexOf('\n', start - 1) + 1;
  const last = end > start && text[end - 1] === '\n' ? end - 1 : end; // the line after the last one is not meant
  const next = text.indexOf('\n', last);
  const to = next === -1 ? text.length : next;
  const sign = STARTS[format]!;
  const lines = text.slice(from, to).split('\n');
  const filled = lines.filter(line => line.trim());
  const off = filled.length > 0 && filled.every(line => sign.test(line));
  let count = 0;
  const changed = lines.map(line => {
    if (!line.trim() && lines.length > 1) return line;
    if (off) return line.replace(sign, '');
    const words = format === 'quote' ? line : line.replace(ANY_START, '');
    const put = format === 'heading' ? '## ' : format === 'small-heading' ? '### ' : format === 'list' ? '- ' : format === 'numbers' ? `${++count}. ` : '> ';
    return put + words;
  }).join('\n');
  const after = text.slice(0, from) + changed + text.slice(to);
  if (start !== end) return { text: after, start: from, end: from + changed.length };
  const caret = Math.max(from, start + changed.length - (to - from));
  return { text: after, start: caret, end: caret };
}

// On lines of its own, with room around it
export function putBlock({ text, start, end }: Selected, block: string, caret = block.length): Selected {
  const before = text.slice(0, start).replace(/[ \t]+$/, '');
  const after = text.slice(end).replace(/^[ \t]+/, '');
  const above = !before || before.endsWith('\n\n') ? '' : before.endsWith('\n') ? '\n' : '\n\n';
  const below = after.startsWith('\n\n') ? '' : after.startsWith('\n') ? '\n' : '\n\n';
  const at = before.length + above.length + (caret === block.length ? block.length + 2 : caret);
  return { text: before + above + block + below + after, start: at, end: at };
}

const ADDRESS = /^https?:\/\/\S+$/i;
const HTTPS = 'https://';

function link({ text, start, end }: Selected): Selected {
  const words = text.slice(start, end).trim();
  if (ADDRESS.test(words)) {
    const caret = start + 1;
    return { text: `${text.slice(0, start)}[](${words})${text.slice(end)}`, start: caret, end: caret };
  }
  const at = start + words.length + 3;
  return { text: `${text.slice(0, start)}[${words}](${HTTPS})${text.slice(end)}`, start: words ? at : start + 1, end: words ? at + HTTPS.length : start + 1 };
}

export function applyFormat(selected: Selected, format: Format): Selected {
  if (format === 'link') return link(selected);
  if (format === 'line') return putBlock(selected, '---');
  const mark = MARKS[format];
  if (!mark) return startLines(selected, format);
  const words = selected.text.slice(selected.start, selected.end);
  if (format === 'code' && words.trim().includes('\n')) return putBlock(selected, `\`\`\`\n${words.replace(/^\n+|\s+$/g, '')}\n\`\`\``);
  return wrapLines(selected, mark);
}

// Enter inside a list or a quote goes on with it. On an empty line of it, it ends. null: an ordinary Enter.
export function enterInList(text: string, caret: number): { text: string; caret: number } | null {
  const start = text.lastIndexOf('\n', caret - 1) + 1;
  const end = text.indexOf('\n', caret) === -1 ? text.length : text.indexOf('\n', caret);
  const found = /^(\s*)([-*+]|(\d{1,9})([.)])|>)( +)(?!\[[ xX]\])(.*)$/.exec(text.slice(start, end));
  if (!found) return null;
  const [, indent, sign, number, dot, space, words] = found;
  if (caret < start + indent.length + sign.length + space.length) return null; // before the words
  if (!words.trim()) return { text: text.slice(0, start) + text.slice(end), caret: start };
  const next = `\n${indent}${number ? `${Number(number) + 1}${dot}` : sign}${space}`;
  return { text: text.slice(0, caret) + next + text.slice(caret), caret: caret + next.length };
}

// The one place where two texts differ, so that the box changes only there and can undo it
export function changeOf(before: string, after: string): { from: number; to: number; put: string } {
  let from = 0;
  const most = Math.min(before.length, after.length);
  while (from < most && before[from] === after[from]) from++;
  let same = 0;
  while (same < most - from && before[before.length - 1 - same] === after[after.length - 1 - same]) same++;
  return { from, to: before.length - same, put: after.slice(from, after.length - same) };
}

export const countWords = (text: string) => text.match(/[\p{L}\p{N}][\p{L}\p{N}'’-]*/gu)?.length ?? 0;
