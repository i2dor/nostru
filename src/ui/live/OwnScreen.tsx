import { useEffect, useRef, useState } from 'react';
import { IconCamera, IconCameraOff, IconMicrophone, IconMicrophoneOff, IconPencil, IconScreenShare, IconUserX } from '@tabler/icons-react';
import { MOST_VIEWERS } from '../../core/live/host';
import { useNav } from '../context/NavContext';
import { heightOf, SCREEN } from './LivePlayer';
import { useName } from './names';
import { FloatingReactions, ReactionBar } from './Reactions';
import { EndButton, TellButton } from './StudioBar';
import { changeTitle, closeDoor, decline, letIn, react, sendAway, switchMicrophone, takePicture, useStudio, type Picture } from './studio';

export const LONGEST_TITLE = 100;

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

// A new guest, a new topic: the title can follow, and those who watch see it change
function TitleEditor({ title }: { title: string }) {
  const [text, setText] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  if (text === null) return <button type="button" onClick={() => { setText(title); setError(''); }} className="flex items-center gap-1 text-xs text-zinc-500 hover:text-accent"><IconPencil size={13} /> Change the title</button>;
  const save = async () => {
    const wanted = text.trim();
    if (busy || !wanted) return;
    if (wanted === title) { setText(null); return; }
    setBusy(true);
    setError('');
    try {
      await changeTitle(wanted);
      setText(null);
    } catch {
      setError('The title was not changed.');
    } finally {
      setBusy(false);
    }
  };
  return (
    <form onSubmit={e => { e.preventDefault(); void save(); }} className="flex w-full items-center gap-2 text-xs">
      <input autoFocus value={text} maxLength={LONGEST_TITLE} onChange={e => setText(e.target.value)} onKeyDown={e => { if (e.key === 'Escape') setText(null); }} disabled={busy} aria-label="The title of your live"
        className="min-w-0 flex-1 rounded-lg bg-zinc-100 px-3 py-1.5 text-sm focus:outline-none dark:bg-zinc-800" />
      {error && <span role="alert" className="text-red-500">{error}</span>}
      <button type="submit" disabled={busy || !text.trim()} className="shrink-0 font-medium text-accent hover:underline disabled:opacity-50">{busy ? 'One moment...' : 'Save'}</button>
      <button type="button" onClick={() => setText(null)} disabled={busy} className="shrink-0 text-zinc-500 hover:underline">Cancel</button>
    </form>
  );
}

// Someone at the door. Their profile opens on a click, and the live goes on meanwhile.
function Knock({ pubkey, full }: { pubkey: string; full: boolean }) {
  const { push } = useNav();
  const name = useName(pubkey);
  return (
    <div className="flex items-center gap-2 text-sm">
      <button type="button" onClick={() => push({ view: 'profile', pubkey })} title="See who it is" className="min-w-0 flex-1 truncate text-left font-medium hover:underline">{name}</button>
      <button type="button" onClick={() => letIn(pubkey)} disabled={full} title={full ? 'All the places are taken' : undefined} className="shrink-0 rounded-full bg-accent px-3 py-1 text-xs font-medium text-white transition-colors hover:bg-accent/90 disabled:opacity-40">Let in</button>
      <button type="button" onClick={() => decline(pubkey)} className="shrink-0 rounded-full border border-zinc-300 px-3 py-1 text-xs text-zinc-600 transition-colors hover:border-red-400 hover:text-red-500 dark:border-zinc-600 dark:text-zinc-300">No</button>
    </div>
  );
}

// The user's own live, in the tab that sends it
export function OwnScreen({ share, screenRef }: { share: number | null; screenRef: (screen: HTMLDivElement | null) => void }) {
  const { viewers, knocks, onAir } = useStudio();
  const watching = viewers.filter(v => v.watching).length;
  return (
    <>
      <div ref={screenRef} className={SCREEN} style={heightOf(share)}><Preview /><FloatingReactions /></div>
      <div className="shrink-0 space-y-2 border-b border-zinc-100 px-4 py-2.5 dark:border-zinc-800">
        <div className="flex flex-wrap items-start justify-between gap-2"><Switches />
          <div className="flex items-center gap-2">
            <TellButton className="py-1.5" />
            <EndButton className="py-1.5" />
          </div>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <ReactionBar onSend={react} />
          {onAir && !onAir.ending && <TitleEditor title={onAir.event.tags.find(t => t[0] === 'title')?.[1] ?? ''} />}
        </div>
        {knocks && knocks.length > 0 && (
          <div role="status" className="space-y-2 rounded-lg border border-accent/40 bg-accent/5 px-3 py-2">
            <div className="flex items-center justify-between gap-2 text-xs text-zinc-500">
              <span>{knocks.length === 1 ? 'Someone asks to come in' : `${knocks.length} ask to come in`}</span>
              <button type="button" onClick={closeDoor} title="Only people that you follow can come in from now on" className="hover:text-red-500 hover:underline">Stop requests</button>
            </div>
            {knocks.map(pubkey => <Knock key={pubkey} pubkey={pubkey} full={viewers.length >= MOST_VIEWERS} />)}
          </div>
        )}
        <div className="flex flex-wrap items-center gap-1.5 text-xs text-zinc-500">
          <span>{watching} of at most {MOST_VIEWERS} watching</span>
          {viewers.map(v => <ViewerRow key={v.pubkey} {...v} />)}
        </div>
      </div>
    </>
  );
}
