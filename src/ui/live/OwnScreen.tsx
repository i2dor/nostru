import { useEffect, useRef, useState } from 'react';
import { IconCamera, IconCameraOff, IconMicrophone, IconMicrophoneOff, IconScreenShare, IconUserX } from '@tabler/icons-react';
import { MOST_VIEWERS } from '../../core/live/host';
import { heightOf, SCREEN } from './LivePlayer';
import { useName } from './names';
import { EndButton } from './StudioBar';
import { sendAway, switchMicrophone, takePicture, useStudio, type Picture } from './studio';

// What the user sends, without its sound, or they would hear themselves
export function Preview() {
  const { stream, picture } = useStudio();
  const video = useRef<HTMLVideoElement>(null);
  useEffect(() => { if (video.current && video.current.srcObject !== stream) video.current.srcObject = stream; }, [stream]);
  if (!stream) return <p className="flex h-full items-center justify-center text-sm text-zinc-400">Your camera is off</p>;
  return (
    // Another video that starts pauses this one, see Shell. What the viewers get is not touched by that.
    <video ref={video} autoPlay muted playsInline onPause={e => { void e.currentTarget.play().catch(() => { /* it is closing */ }); }}
      aria-label="What you show" className={`h-full w-full object-contain ${picture === 'camera' ? '-scale-x-100' : ''}`} />
  );
}

export function reasonOf(error: unknown): string {
  const name = error instanceof DOMException ? error.name : '';
  if (name === 'NotAllowedError') return 'Chrome did not get your permission. Press the camera sign in its address bar to change that.';
  if (name === 'NotFoundError') return 'Nostru found no such device on this computer.';
  if (name === 'NotReadableError') return 'Another program uses it now, or the computer does not let Chrome have it.';
  return 'It could not be turned on.';
}

export function Switches({ dark }: { dark?: boolean }) {
  const { picture, microphone } = useStudio();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const act = async (what: () => Promise<void>, asksChrome: boolean) => {
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      await what();
    } catch (e) {
      // Closing the window that asks which screen to show is no mistake
      if (!(asksChrome && e instanceof DOMException && e.name === 'NotAllowedError')) setError(reasonOf(e));
    } finally {
      setBusy(false);
    }
  };
  const look = (on: boolean) => `flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium transition-colors disabled:opacity-50 ${on
    ? 'bg-accent text-white' : dark ? 'bg-white/15 text-white hover:bg-white/25' : 'bg-zinc-100 text-zinc-600 hover:text-zinc-900 dark:bg-zinc-800 dark:text-zinc-300'}`;
  const show = (wanted: Picture) => act(() => takePicture(picture === wanted ? 'none' : wanted), wanted === 'screen');
  return (
    <div className="space-y-1">
      <div className="flex flex-wrap gap-2">
        <button type="button" disabled={busy} aria-pressed={picture === 'camera'} onClick={() => void show('camera')} className={look(picture === 'camera')}>
          {picture === 'camera' ? <IconCamera size={14} /> : <IconCameraOff size={14} />} Camera
        </button>
        <button type="button" disabled={busy} aria-pressed={microphone} onClick={() => void act(() => switchMicrophone(!microphone), false)} className={look(microphone)}>
          {microphone ? <IconMicrophone size={14} /> : <IconMicrophoneOff size={14} />} Microphone
        </button>
        <button type="button" disabled={busy} aria-pressed={picture === 'screen'} onClick={() => void show('screen')} className={look(picture === 'screen')}>
          <IconScreenShare size={14} /> Screen
        </button>
      </div>
      {error && <p role="alert" className="text-xs text-red-500">{error}</p>}
    </div>
  );
}

function ViewerRow({ pubkey, watching }: { pubkey: string; watching: boolean }) {
  const name = useName(pubkey);
  return (
    <span className="flex items-center gap-1 rounded-full bg-zinc-100 py-0.5 pl-2.5 pr-1 text-xs dark:bg-zinc-800">
      <span className="max-w-[10rem] truncate">{name}{!watching && ' (connecting)'}</span>
      <button type="button" onClick={() => sendAway(pubkey)} aria-label={`Remove ${name} from this live`} title="Remove from this live" className="p-0.5 text-zinc-400 hover:text-red-500"><IconUserX size={13} /></button>
    </span>
  );
}

// The user's own live, in the tab that sends it
export function OwnScreen({ share, screenRef }: { share: number | null; screenRef: (screen: HTMLDivElement | null) => void }) {
  const { viewers } = useStudio();
  const watching = viewers.filter(v => v.watching).length;
  return (
    <>
      <div ref={screenRef} className={SCREEN} style={heightOf(share)}><Preview /></div>
      <div className="shrink-0 space-y-2 border-b border-zinc-100 px-4 py-2.5 dark:border-zinc-800">
        <div className="flex flex-wrap items-start justify-between gap-2"><Switches /><EndButton className="py-1.5" /></div>
        <div className="flex flex-wrap items-center gap-1.5 text-xs text-zinc-500">
          <span>{watching} of at most {MOST_VIEWERS} watching</span>
          {viewers.map(v => <ViewerRow key={v.pubkey} {...v} />)}
        </div>
      </div>
    </>
  );
}
