import { useEffect, useRef, useState } from 'react';
import { IconPlayerPauseFilled, IconPlayerPlayFilled } from '@tabler/icons-react';
import type { MediaFile } from '../../core/events/media';
import { clock } from '../../core/clip/video';

const BARS = 48;
let playing: HTMLAudioElement | null = null; // one voice at a time

// As many bars as there is room for, each as high as the loudest moment in it
export function barsFor(waveform: number[] | undefined, count = BARS): number[] {
  if (!waveform?.length) return Array.from({ length: count }, () => 20);
  const step = waveform.length / count;
  return Array.from({ length: count }, (_, i) => Math.max(8, ...waveform.slice(Math.floor(i * step), Math.max(Math.floor(i * step) + 1, Math.floor((i + 1) * step)))));
}

// A voice, or another sound in a post. Its server is asked only when somebody listens.
export function VoicePlayer({ file }: { file: MediaFile }) {
  const sound = useRef<HTMLAudioElement>(null);
  const [on, setOn] = useState(false);
  const [at, setAt] = useState(0);
  const [length, setLength] = useState(file.seconds ?? 0);
  const [failed, setFailed] = useState(false);
  const [begun, setBegun] = useState(false); // to move in it asks the server too, so that waits for the first Play

  useEffect(() => {
    const element = sound.current;
    return () => { element?.pause(); if (playing === element) playing = null; }; // it would go on without its card
  }, []);

  const toggle = () => {
    const element = sound.current;
    if (!element) return;
    if (!element.paused) { element.pause(); return; }
    if (playing && playing !== element) playing.pause();
    playing = element;
    setBegun(true);
    element.play().catch((e: unknown) => { if (!(e instanceof DOMException && e.name === 'AbortError')) setFailed(true); });
  };
  const goTo = (second: number) => {
    setAt(second);
    if (sound.current) sound.current.currentTime = second;
  };

  if (failed) {
    return (
      <p className="text-xs text-zinc-400">
        This recording cannot be played here.{' '}
        <a href={file.urls[0]} target="_blank" rel="noopener noreferrer" onClick={e => e.stopPropagation()} className="text-accent hover:underline">Open the link</a>
      </p>
    );
  }
  const part = length > 0 ? Math.min(1, at / length) : 0;
  const bars = barsFor(file.waveform);
  return (
    <div className="max-w-md cursor-default space-y-1" onClick={e => e.stopPropagation()}>
      <div className="flex items-center gap-3 rounded-xl border border-zinc-200 px-3 py-2 dark:border-zinc-700">
        <button type="button" onClick={toggle} aria-label={on ? 'Pause' : 'Play'} title={on ? 'Pause' : 'Play'}
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-accent text-white transition-colors hover:bg-accent/90">
          {on ? <IconPlayerPauseFilled size={17} /> : <IconPlayerPlayFilled size={17} />}
        </button>
        <div className="relative flex h-9 min-w-0 flex-1 items-center gap-px rounded focus-within:ring-1 focus-within:ring-accent">
          {bars.map((bar, i) => (
            <span key={i} aria-hidden style={{ height: `${bar}%` }} className={`min-w-0 flex-1 rounded-full ${i / bars.length < part ? 'bg-accent' : 'bg-zinc-300 dark:bg-zinc-600'}`} />
          ))}
          <input type="range" min={0} max={Math.max(length, 0.1)} step={0.1} value={Math.min(at, length)} disabled={!length || !begun} onChange={e => goTo(Number(e.target.value))}
            aria-label="Where it plays" aria-valuetext={clock(Math.floor(at))} className="absolute inset-0 h-full w-full cursor-pointer opacity-0 disabled:cursor-default" />
        </div>
        <span className="shrink-0 text-xs tabular-nums text-zinc-500">{length || at ? clock(Math.round(on || at ? at : length)) : ''}</span>
      </div>
      {file.alt && <p className="whitespace-pre-wrap break-words text-sm leading-relaxed text-zinc-700 dark:text-zinc-300">{file.alt}</p>}
      <audio ref={sound} preload="none" aria-hidden
        onPlay={() => setOn(true)} onPause={() => setOn(false)} onEnded={() => { setOn(false); setAt(0); }}
        onTimeUpdate={e => setAt(e.currentTarget.currentTime)}
        onLoadedMetadata={e => { const { duration } = e.currentTarget; if (Number.isFinite(duration) && duration > 0) setLength(duration); if (at > 0) e.currentTarget.currentTime = at; }}>
        {file.urls.map((url, i) => <source key={url} src={url} onError={i === file.urls.length - 1 ? () => setFailed(true) : undefined} />)}
      </audio>
    </div>
  );
}
