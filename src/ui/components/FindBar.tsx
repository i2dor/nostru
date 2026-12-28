import { useCallback, useEffect, useRef, useState, type KeyboardEvent, type RefObject } from 'react';
import { IconChevronDown, IconChevronUp, IconX } from '@tabler/icons-react';
import { findText } from '../../core/find/findText';

const MAX_MATCHES = 1000;
const ALL = 'nostru-find';
const ACTIVE = 'nostru-find-active';
// Highlights are painted over the text. The page itself is not changed, so React is not disturbed.
const STYLE = `::highlight(${ALL}){background-color:#fde047;color:#000}::highlight(${ACTIVE}){background-color:#f97316;color:#000}`;

const Field = 'input';

interface Registry { set(name: string, value: unknown): void; delete(name: string): void }
type HighlightCtor = new (...ranges: Range[]) => unknown;
const registry = () => (CSS as unknown as { highlights?: Registry }).highlights;
const Highlighter = () => (globalThis as unknown as { Highlight?: HighlightCtor }).Highlight;

function paint(name: string, ranges: Range[]) {
  const Ctor = Highlighter();
  if (!Ctor) return;
  if (ranges.length) registry()?.set(name, new Ctor(...ranges));
  else registry()?.delete(name);
}

// Visible text only, grouped by the nearest block, so a match can cross a link or bold text
function collectRanges(root: HTMLElement, query: string): Range[] {
  const groups = new Map<Element, Text[]>();
  const blockOf = new Map<Element, Element | null>();
  const findBlock = (start: Element): Element | null => {
    const known = blockOf.get(start);
    if (known !== undefined) return known;
    let block: Element | null = null;
    if (!start.closest('[data-find-ignore]') && start.checkVisibility()) {
      block = start;
      while (block.parentElement && block !== root && getComputedStyle(block).display === 'inline') block = block.parentElement;
    }
    blockOf.set(start, block);
    return block;
  };
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  for (let n = walker.nextNode(); n; n = walker.nextNode()) {
    const parent = n.parentElement;
    const block = parent && n.nodeValue ? findBlock(parent) : null;
    if (!block) continue;
    const list = groups.get(block);
    if (list) list.push(n as Text);
    else groups.set(block, [n as Text]);
  }
  const out: Range[] = [];
  for (const nodes of groups.values()) {
    for (const m of findText(nodes.map(t => t.data), query, MAX_MATCHES - out.length)) {
      const range = document.createRange();
      range.setStart(nodes[m.startNode], m.startOffset);
      range.setEnd(nodes[m.endNode], m.endOffset);
      out.push(range);
    }
    if (out.length >= MAX_MATCHES) break;
  }
  return out;
}

export function FindBar({ rootRef, focusKey, onClose }: {
  rootRef: RefObject<HTMLElement | null>;
  focusKey: number;
  onClose: () => void;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const rangesRef = useRef<Range[]>([]);
  const activeRef = useRef(0);
  const [query, setQuery] = useState('');
  const [count, setCount] = useState(0);
  const [active, setActive] = useState(0);

  const show = useCallback((index: number, scroll: boolean) => {
    activeRef.current = index;
    setActive(index);
    const range = rangesRef.current[index];
    paint(ACTIVE, range ? [range] : []);
    if (range && scroll) range.startContainer.parentElement?.scrollIntoView({ block: 'center' });
  }, []);

  const refresh = useCallback((text: string, restart: boolean) => {
    const root = rootRef.current;
    rangesRef.current = root ? collectRanges(root, text) : [];
    const total = rangesRef.current.length;
    setCount(total);
    paint(ALL, rangesRef.current);
    show(restart ? 0 : Math.max(0, Math.min(activeRef.current, total - 1)), restart);
  }, [rootRef, show]);

  useEffect(() => { inputRef.current?.focus(); inputRef.current?.select(); }, [focusKey]);

  useEffect(() => {
    refresh(query, true);
    const root = rootRef.current;
    if (!root || !query) return;
    // new posts, another tab or another screen
    let timer: ReturnType<typeof setTimeout> | undefined;
    const observer = new MutationObserver(records => {
      const own = records.every(r => (r.target instanceof Element ? r.target : r.target.parentElement)?.closest('[data-find-ignore]'));
      if (own) return;
      clearTimeout(timer);
      timer = setTimeout(() => refresh(query, false), 200);
    });
    observer.observe(root, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ['class'] });
    return () => { clearTimeout(timer); observer.disconnect(); };
  }, [query, refresh, rootRef]);

  useEffect(() => {
    const sheet = new CSSStyleSheet();
    sheet.replaceSync(STYLE);
    document.adoptedStyleSheets = [...document.adoptedStyleSheets, sheet];
    return () => {
      paint(ALL, []);
      paint(ACTIVE, []);
      document.adoptedStyleSheets = document.adoptedStyleSheets.filter(s => s !== sheet);
    };
  }, []);

  const step = (by: number) => { if (count > 0) show((activeRef.current + by + count) % count, true); };

  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key === 'Escape') { e.preventDefault(); onClose(); }
    if (e.key === 'Enter') { e.preventDefault(); step(e.shiftKey ? -1 : 1); }
  };

  const button = 'p-1 text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 disabled:opacity-40';
  return (
    <div data-find-ignore className="flex items-center gap-1 px-3 py-1.5 border-b border-zinc-100 dark:border-zinc-800 shrink-0">
      <Field
        ref={inputRef}
        type="text"
        value={query}
        onChange={e => setQuery(e.target.value)}
        onKeyDown={onKeyDown}
        placeholder="Find on this screen"
        aria-label="Find on this screen"
        className="flex-1 min-w-0 px-2 py-1 text-sm rounded bg-zinc-100 dark:bg-zinc-800 focus:outline-none"
      />
      <span className="text-xs text-zinc-400 tabular-nums whitespace-nowrap">{query ? `${count ? active + 1 : 0}/${count}` : ''}</span>
      <button type="button" className={button} onClick={() => step(-1)} disabled={count === 0} aria-label="Previous match"><IconChevronUp size={14} /></button>
      <button type="button" className={button} onClick={() => step(1)} disabled={count === 0} aria-label="Next match"><IconChevronDown size={14} /></button>
      <button type="button" className={button} onClick={onClose} aria-label="Close find"><IconX size={14} /></button>
    </div>
  );
}
