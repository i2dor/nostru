// How far a video is, and a way to end it
export function UploadBar({ part, onStop }: { part: number; onStop?: () => void }) {
  return (
    <div className="flex items-center gap-2 text-xs text-zinc-500 dark:text-zinc-400">
      <div role="progressbar" aria-label="Sending the video" aria-valuenow={Math.round(part * 100)} className="h-1.5 flex-1 overflow-hidden rounded-full bg-zinc-200 dark:bg-zinc-700">
        <div className="h-full bg-accent transition-[width]" style={{ width: `${part * 100}%` }} />
      </div>
      <span className="tabular-nums">{part < 1 ? `${Math.round(part * 100)}%` : 'Almost there...'}</span>
      {part < 1 && onStop && <button type="button" onClick={onStop} className="text-accent hover:underline">Stop</button>}
    </div>
  );
}
