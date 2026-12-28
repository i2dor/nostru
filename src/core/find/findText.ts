export interface TextMatch { startNode: number; startOffset: number; endNode: number; endOffset: number }

function fold(ch: string): string {
  if (/\s/.test(ch)) return ' ';
  return ch.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
}

// Finds query in one block of text split over several text nodes, like the browser's own find:
// case and accents are ignored, and a match may run from one node into the next.
export function findText(nodes: readonly string[], query: string, max = 1000): TextMatch[] {
  const needle = Array.from(query, fold).join('');
  if (!needle.trim()) return [];
  let text = '';
  const from: { node: number; start: number; end: number }[] = [];
  nodes.forEach((value, node) => {
    let start = 0;
    for (const ch of value) {
      const folded = fold(ch);
      for (let i = 0; i < folded.length; i++) from.push({ node, start, end: start + ch.length });
      text += folded;
      start += ch.length;
    }
  });
  const out: TextMatch[] = [];
  let at = text.indexOf(needle);
  while (at !== -1 && out.length < max) {
    const a = from[at];
    const b = from[at + needle.length - 1];
    out.push({ startNode: a.node, startOffset: a.start, endNode: b.node, endOffset: b.end });
    at = text.indexOf(needle, at + needle.length);
  }
  return out;
}

export function isFindShortcut(e: { key: string; metaKey: boolean; ctrlKey: boolean; altKey: boolean; shiftKey: boolean }, mac: boolean): boolean {
  if (e.altKey || e.shiftKey || e.key.toLowerCase() !== 'f') return false;
  return mac ? e.metaKey && !e.ctrlKey : e.ctrlKey && !e.metaKey;
}
