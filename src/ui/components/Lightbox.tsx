import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { IconChevronLeft, IconChevronRight, IconDownload, IconExternalLink, IconMinus, IconPlus, IconRepeat, IconX } from '@tabler/icons-react';
import { afterClick, closer, fitting, moveBy, zoomTo, type Size, type View } from '../../core/media/zoom';

// urls: the same picture on several servers. name: for the file, when the address has none.
export interface Shown { urls: string[]; alt?: string; name?: string }
export type OpenPictures = (pictures: Shown[], at: number) => void;

const STEP = 1.4;
const MOVED = 4; // pixels that make a click a drag
const MIDDLE = { x: 0, y: 0 };

async function save(url: string, name?: string): Promise<void> {
  try {
    const blobUrl = URL.createObjectURL(await (await fetch(url)).blob());
    const a = document.createElement('a');
    a.href = blobUrl;
    a.download = name ?? url.split('/').pop()?.split('?')[0] ?? 'image';
    a.click();
    setTimeout(() => URL.revokeObjectURL(blobUrl), 10_000);
  } catch {
    window.open(url, '_blank', 'noopener');
  }
}

const BUTTON = 'flex h-8 min-w-8 items-center justify-center gap-1.5 rounded-lg bg-white/10 px-2 text-xs text-white transition-colors hover:bg-white/20 disabled:opacity-30';

// One picture on the whole screen. A click shows it closer, the next one closes it.
function Stage({ picture, onClose }: { picture: Shown; onClose: () => void }) {
  const box = useRef<HTMLDivElement>(null);
  const [tried, setTried] = useState(0);
  const [size, setSize] = useState<Size | null>(null);
  const [screen, setScreen] = useState<Size | null>(null);
  const [view, setView] = useState<View | null>(null); // null: as it fits
  const drag = useRef<{ x: number; y: number; moved: boolean } | null>(null);
  const url = picture.urls[tried];

  useEffect(() => {
    const watch = new ResizeObserver(([entry]) => {
      const { width, height } = entry.contentRect;
      if (width > 0 && height > 0) { setScreen({ width, height }); setView(null); }
    });
    watch.observe(box.current!);
    return () => watch.disconnect();
  }, []);

  const now: View | null = size && screen ? view ?? { scale: fitting(size, screen), x: 0, y: 0 } : null;
  const latest = useRef({ now, size, screen });
  latest.current = { now, size, screen };

  const zoom = useCallback((by: number | 'fit', at = MIDDLE) => {
    const { now: before, size: of, screen: on } = latest.current;
    if (!before || !of || !on) return;
    const next = by === 'fit' ? null : zoomTo(before, before.scale * by, at, of, on);
    if (next) latest.current.now = next; // several turns of the wheel may come before the next drawing
    setView(next);
  }, []);

  const place = (e: { clientX: number; clientY: number }) => {
    const { left, top, width, height } = box.current!.getBoundingClientRect();
    return { x: e.clientX - left - width / 2, y: e.clientY - top - height / 2 };
  };

  useEffect(() => {
    const el = box.current!;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault(); // or a pinch would zoom all of Nostru
      zoom(Math.exp(-Math.max(-60, Math.min(60, e.deltaY)) * (e.ctrlKey ? 0.012 : 0.004)), place(e));
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.key === '+' || e.key === '=') zoom(STEP);
      else if (e.key === '-') zoom(1 / STEP);
      else if (e.key === '0') zoom('fit');
      else return;
      e.preventDefault();
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    document.addEventListener('keydown', onKey);
    return () => {
      el.removeEventListener('wheel', onWheel);
      document.removeEventListener('keydown', onKey);
    };
  }, [zoom]);

  const larger = !!now && !!size && !!screen && (size.width * now.scale > screen.width + 1 || size.height * now.scale > screen.height + 1);
  const click = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (drag.current?.moved) { drag.current = null; return; }
    if (!now || !size || !screen) return;
    const next = afterClick(now, place(e), size, screen);
    if (next) setView(next);
    else onClose();
  };

  return (
    <>
      <div
        ref={box}
        className="relative min-h-0 flex-1 touch-none select-none overflow-hidden"
        onPointerDown={e => { if (e.button === 0) drag.current = { x: e.clientX, y: e.clientY, moved: false }; }}
        onPointerMove={e => {
          const from = drag.current;
          if (!from || !(e.buttons & 1) || !now || !size || !screen) return;
          const [dx, dy] = [e.clientX - from.x, e.clientY - from.y];
          if (!from.moved && Math.hypot(dx, dy) < MOVED) return;
          drag.current = { x: e.clientX, y: e.clientY, moved: true };
          setView(moveBy(now, dx, dy, size, screen));
        }}
        onClick={e => { if (drag.current?.moved) { e.stopPropagation(); drag.current = null; } else onClose(); }}
      >
        {url ? (
          <img
            key={url}
            src={url}
            alt={picture.alt ?? ''}
            draggable={false}
            onLoad={e => { const { naturalWidth: width, naturalHeight: height } = e.currentTarget; setSize(width && height ? { width, height } : { width: 800, height: 800 }); }}
            onError={() => setTried(n => n + 1)}
            onClick={click}
            className={`absolute left-1/2 top-1/2 max-w-none ${now ? '' : 'opacity-0'} ${larger ? 'cursor-grab active:cursor-grabbing' : now && size && screen && now.scale < closer(size, screen) * 0.98 ? 'cursor-zoom-in' : 'cursor-zoom-out'}`}
            style={now && size ? { width: size.width * now.scale, height: size.height * now.scale, transform: `translate(calc(-50% + ${now.x}px), calc(-50% + ${now.y}px))` } : undefined}
          />
        ) : <p className="absolute inset-0 flex items-center justify-center text-sm text-zinc-300">This picture is no longer on its server.</p>}
        {url && !now && <span className="absolute left-1/2 top-1/2 -ml-3 -mt-3 h-6 w-6 animate-spin rounded-full border-2 border-white/30 border-t-white" />}
      </div>
      <div className="flex shrink-0 items-center justify-center gap-2 px-4 py-3" onClick={e => e.stopPropagation()}>
        <button type="button" onClick={() => zoom(1 / STEP)} disabled={!now} aria-label="Smaller" title="Smaller" className={BUTTON}><IconMinus size={15} /></button>
        <button type="button" onClick={() => zoom('fit')} disabled={!now} aria-label="Fit the screen" title="Fit the screen" className={`${BUTTON} w-14 tabular-nums`}>{now ? `${Math.round(now.scale * 100)}%` : ''}</button>
        <button type="button" onClick={() => zoom(STEP)} disabled={!now} aria-label="Larger" title="Larger" className={BUTTON}><IconPlus size={15} /></button>
      </div>
      {picture.alt && <p className="max-h-20 shrink-0 overflow-y-auto px-6 pb-3 text-center text-xs text-zinc-300" onClick={e => e.stopPropagation()}>{picture.alt}</p>}
    </>
  );
}

export function Lightbox({ pictures, at, onClose, onRepost }: { pictures: Shown[]; at: number; onClose: () => void; onRepost?: () => void }) {
  const [index, setIndex] = useState(at);
  const picture = pictures[index];
  const many = pictures.length > 1;
  const go = useCallback((by: number) => setIndex(i => Math.min(pictures.length - 1, Math.max(0, i + by))), [pictures.length]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      else if (e.key === 'ArrowLeft') go(-1);
      else if (e.key === 'ArrowRight') go(1);
      else return;
      e.preventDefault();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose, go]);

  // Outside of everything else, since a blurred message would hold it inside its own frame
  return createPortal(
    <div role="dialog" aria-label="Picture" className="fixed inset-0 z-[200] flex flex-col bg-black/95" onClick={e => { e.stopPropagation(); onClose(); }}>
      <div className="flex shrink-0 items-center gap-2 px-4 py-3" onClick={e => e.stopPropagation()}>
        {onRepost && <button type="button" onClick={onRepost} className={BUTTON}><IconRepeat size={13} /> Repost note</button>}
        {many && <span className="px-1 text-xs tabular-nums text-zinc-300">{index + 1} of {pictures.length}</span>}
        <span className="flex-1" />
        <a href={picture.urls[0]} target="_blank" rel="noopener noreferrer" aria-label="Open in a tab" title="Open in a tab" className={BUTTON}><IconExternalLink size={14} /></a>
        <button type="button" onClick={() => void save(picture.urls[0], picture.name)} className={BUTTON}><IconDownload size={13} /> Save</button>
        <button type="button" onClick={onClose} aria-label="Close" title="Close" className={BUTTON}><IconX size={14} /></button>
      </div>
      <div className="relative flex min-h-0 flex-1 flex-col">
        <Stage key={index} picture={picture} onClose={onClose} />
        {many && ([[-1, IconChevronLeft, 'left-2', 'Previous picture'], [1, IconChevronRight, 'right-2', 'Next picture']] as const).map(([by, Icon, side, label]) => (
          <button key={by} type="button" disabled={!pictures[index + by]} onClick={e => { e.stopPropagation(); go(by); }} aria-label={label} title={label}
            className={`absolute top-1/2 ${side} -mt-5 flex h-10 w-10 items-center justify-center rounded-full bg-black/60 text-white transition-colors hover:bg-black/80 disabled:hidden`}>
            <Icon size={20} />
          </button>
        ))}
      </div>
    </div>,
    document.body,
  );
}
