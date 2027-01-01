import type { KeyboardEvent, ReactNode, RefObject } from 'react';
import {
  IconBold, IconCode, IconH2, IconH3, IconItalic, IconLink, IconList, IconListNumbers, IconMinus, IconQuote, IconStrikethrough,
} from '@tabler/icons-react';
import { applyFormat, changeOf, enterInList, type Format, type Selected } from '../../core/text/format';

const BUTTONS: Record<Format, { icon: typeof IconBold; label: string }> = {
  heading: { icon: IconH2, label: 'Heading' },
  'small-heading': { icon: IconH3, label: 'Small heading' },
  bold: { icon: IconBold, label: 'Bold' },
  italic: { icon: IconItalic, label: 'Italic' },
  strike: { icon: IconStrikethrough, label: 'Crossed out' },
  link: { icon: IconLink, label: 'Link' },
  list: { icon: IconList, label: 'List' },
  numbers: { icon: IconListNumbers, label: 'Numbered list' },
  quote: { icon: IconQuote, label: 'Quote' },
  code: { icon: IconCode, label: 'Code' },
  line: { icon: IconMinus, label: 'Line across' },
};
const KEYS: Record<string, Format> = { b: 'bold', i: 'italic', k: 'link' };
export const ALL_FORMATS = Object.keys(BUTTONS) as Format[];

// Changes only the place that is different, and as if it was typed: so Undo takes it back
export function change(box: HTMLTextAreaElement, next: Selected, onText: (text: string) => void): void {
  const { from, to, put } = changeOf(box.value, next.text);
  box.focus();
  if (from !== to || put) {
    box.setSelectionRange(from, to);
    // While the box is out of sight it cannot have the cursor, and the words would go somewhere else
    const done = document.activeElement !== box ? false : put ? document.execCommand('insertText', false, put) : document.execCommand('delete');
    if (!done || box.value !== next.text) onText(next.text);
  }
  const select = () => box.setSelectionRange(next.start, next.end);
  select();
  requestAnimationFrame(select);
}

const selectedIn = (box: HTMLTextAreaElement): Selected => ({ text: box.value, start: box.selectionStart, end: box.selectionEnd });

// Ctrl or Cmd with B, I or K, and Enter in a list. true: it was one of these.
export function onFormatKey(e: KeyboardEvent<HTMLTextAreaElement>, onText: (text: string) => void): boolean {
  if (e.nativeEvent.isComposing || e.altKey || e.shiftKey) return false;
  const box = e.currentTarget;
  const format = e.metaKey || e.ctrlKey ? KEYS[e.key.toLowerCase()] : undefined;
  if (format) {
    e.preventDefault();
    change(box, applyFormat(selectedIn(box), format), onText);
    return true;
  }
  if (e.key !== 'Enter' || e.metaKey || e.ctrlKey || box.selectionStart !== box.selectionEnd) return false;
  const next = enterInList(box.value, box.selectionStart);
  if (!next) return false;
  e.preventDefault();
  change(box, { text: next.text, start: next.caret, end: next.caret }, onText);
  return true;
}

export function FormatBar({ box, onText, formats = ALL_FORMATS, disabled, children }: {
  box: RefObject<HTMLTextAreaElement | null>;
  onText: (text: string) => void;
  formats?: Format[];
  disabled?: boolean;
  children?: ReactNode; // more buttons, at the end
}) {
  return (
    <div role="toolbar" aria-label="Formatting" className="flex flex-wrap items-center gap-0.5">
      {formats.map(format => {
        const { icon: Icon, label } = BUTTONS[format];
        const key = Object.keys(KEYS).find(k => KEYS[k] === format);
        return (
          // The text box keeps the cursor
          <button key={format} type="button" disabled={disabled} onMouseDown={e => e.preventDefault()}
            onClick={() => { if (box.current) change(box.current, applyFormat(selectedIn(box.current), format), onText); }}
            aria-label={label} title={key ? `${label} (Ctrl or Cmd + ${key.toUpperCase()})` : label}
            className="rounded p-1.5 text-zinc-500 transition-colors hover:bg-zinc-100 hover:text-accent disabled:opacity-40 dark:text-zinc-400 dark:hover:bg-zinc-800">
            <Icon size={16} />
          </button>
        );
      })}
      {children}
    </div>
  );
}
