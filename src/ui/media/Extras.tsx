import { useEffect, useRef, useState, type ReactNode } from 'react';
import { IconGif, IconMoodSmile } from '@tabler/icons-react';
import { EmojiBox } from './EmojiBox';
import { GifCollection } from './GifCollection';

// Puts something where the cursor is in a text box, also when the box lost the focus to a button
export function putIn(box: HTMLTextAreaElement | null, value: string, piece: string, change: (value: string) => void): void {
  const start = Math.min(box?.selectionStart ?? value.length, value.length);
  const end = Math.max(start, Math.min(box?.selectionEnd ?? start, value.length));
  change(value.slice(0, start) + piece + value.slice(end));
  const after = start + piece.length;
  requestAnimationFrame(() => box?.setSelectionRange(after, after));
}

// The GIFs and the emojis open right next to their buttons, in the place where the user writes, not over the page.
// Around a row of buttons: `children` gets the two to put in it, and the box stands under the row, or above it.
// gifApart: the GIFs have no button of their own, `children` gets what opens them
export function WithExtras({ onGif, onEmoji, disabled, above, gifApart, children }: {
  onGif: (gif: string) => void;
  onEmoji: (emoji: string) => void;
  disabled?: boolean;
  above?: boolean;
  gifApart?: boolean;
  children: (buttons: ReactNode, openGifs: () => void) => ReactNode;
}) {
  const [open, setOpen] = useState<'gif' | 'emoji' | null>(null);
  const box = useRef<HTMLDivElement>(null);
  // Near the edge of the panel, what is written moves up until the whole box shows
  useEffect(() => {
    const element = box.current;
    if (!open || !element) return;
    const show = () => element.scrollIntoView({ block: 'nearest' });
    const watch = new ResizeObserver(show); // the GIFs come a moment later
    watch.observe(element);
    return () => watch.disconnect();
  }, [open]);
  const button = (which: 'gif' | 'emoji', label: string, icon: ReactNode) => (
    <button type="button" onClick={() => setOpen(now => (now === which ? null : which))} disabled={disabled} aria-label={label} title={label} aria-expanded={open === which}
      className={`${open === which ? 'text-accent' : 'text-zinc-400'} hover:text-accent disabled:opacity-40 transition-colors`}>
      {icon}
    </button>
  );
  const row = children(
    <>
      {!gifApart && button('gif', 'Add a GIF', <IconGif size={19} />)}
      {button('emoji', 'Add an emoji', <IconMoodSmile size={17} />)}
    </>,
    () => setOpen('gif'),
  );
  const shown = open && (
    <div ref={box} className={`p-2.5 rounded-lg border border-accent/50 bg-white dark:bg-zinc-900 ${above ? 'mb-2' : ''}`}
      onKeyDown={e => { if (e.key === 'Escape') { e.stopPropagation(); setOpen(null); } }}>
      {open === 'gif' ? <GifCollection onPick={gif => { setOpen(null); onGif(gif); }} /> : <EmojiBox onPick={onEmoji} />}
    </div>
  );
  return <>{above && shown}{row}{!above && shown}</>;
}
