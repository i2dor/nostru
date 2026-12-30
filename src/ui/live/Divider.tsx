import { useRef } from 'react';
import { LEAST, MOST } from '../../core/store/liveScreen';

const STEP = 0.05;
const MIN_CHAT = 96; // pixels, as the chat has it in LiveView

// The line between a live and its chat. Dragged, or moved with the arrow keys, it gives more place to one or the other.
export function Divider({ screen, chat, share, onShare }: {
  screen: HTMLElement;
  chat: HTMLElement | null;
  share: number | null;
  onShare: (share: number | null) => void;
}) {
  const drag = useRef<{ y: number; height: number; most: number; now: number } | null>(null);
  const whole = () => screen.parentElement?.clientHeight || 1;

  const start = (e: React.PointerEvent<HTMLDivElement>) => {
    const height = screen.offsetHeight;
    const room = Math.max(0, (chat?.offsetHeight ?? 0) - MIN_CHAT);
    drag.current = { y: e.clientY, height, most: Math.min(height + room, whole() * MOST), now: height };
    e.currentTarget.setPointerCapture(e.pointerId);
  };
  // While it moves, only the picture is told, not the whole chat
  const move = (e: React.PointerEvent) => {
    const at = drag.current;
    if (!at) return;
    at.now = Math.max(whole() * LEAST, Math.min(at.most, at.height + e.clientY - at.y));
    screen.style.maxHeight = 'none';
    screen.style.height = `${at.now}px`;
  };
  const end = () => {
    const at = drag.current;
    drag.current = null;
    if (at && at.now !== at.height) onShare(at.now / whole());
  };

  const now = share ?? screen.offsetHeight / whole();
  return (
    <div
      role="separator"
      aria-orientation="horizontal"
      aria-label="Height of the picture"
      aria-valuemin={LEAST * 100}
      aria-valuemax={MOST * 100}
      aria-valuenow={Math.round(now * 100)}
      tabIndex={0}
      title="Drag to change the height. Double-click to put it back."
      onPointerDown={start}
      onPointerMove={move}
      onPointerUp={end}
      onPointerCancel={end}
      onDoubleClick={() => onShare(null)}
      onKeyDown={e => {
        if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return;
        e.preventDefault();
        onShare(now + (e.key === 'ArrowDown' ? STEP : -STEP));
      }}
      className="group flex h-3 shrink-0 cursor-row-resize touch-none select-none items-center justify-center border-b border-zinc-100 focus:outline-none dark:border-zinc-800"
    >
      <span className="h-1 w-10 rounded-full bg-zinc-300 transition-colors group-hover:bg-accent group-focus-visible:bg-accent dark:bg-zinc-600" />
    </div>
  );
}
