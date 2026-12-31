import { useCallback, useEffect, useRef, useState, type RefObject } from 'react';
import { IconCamera, IconCameraOff, IconHandStop, IconMicrophone, IconMicrophoneOff } from '@tabler/icons-react';
import type { Place, Seat } from '../../core/live/watch';
import { reasonOf } from './OwnScreen';

const CAMERA = { width: { ideal: 1280 }, height: { ideal: 720 }, frameRate: { ideal: 30, max: 30 } };
const PILL = 'flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium transition-colors disabled:opacity-50';
const PLAIN = `${PILL} bg-zinc-100 text-zinc-600 hover:text-zinc-900 dark:bg-zinc-800 dark:text-zinc-300 dark:hover:text-white`;
const STRONG = `${PILL} bg-accent text-white hover:bg-accent/90`;

// For someone who watches: from asking to come on the screen to leaving it. The camera goes on only with their own click,
// and off as soon as they are not on the screen any more, whoever ended it.
export function OnTheScreen({ place, seat, host }: { place: Place; seat: RefObject<Seat>; host: string }) {
  const camera = useRef<MediaStreamTrack | null>(null);
  const microphone = useRef<MediaStreamTrack | null>(null);
  const [sees, setSees] = useState(false);
  const [hears, setHears] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const visit = useRef(0); // grows when the camera has to be off, also while Chrome still asks

  const dark = useCallback(() => {
    visit.current++;
    camera.current?.stop();
    microphone.current?.stop();
    camera.current = microphone.current = null;
    setSees(false);
    setHears(false);
  }, []);
  useEffect(() => dark, [dark]);
  useEffect(() => { if (place === 'away') dark(); }, [place, dark]);

  const watchEnd = (track: MediaStreamTrack) => {
    track.addEventListener('ended', () => { // it was unplugged
      if (camera.current === track) { camera.current = null; setSees(false); void seat.current?.swap('video', null); }
      if (microphone.current === track) { microphone.current = null; setHears(false); void seat.current?.swap('audio', null); }
    });
  };
  const act = async (what: () => Promise<void>) => {
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      await what();
    } catch (e) {
      setError(e instanceof DOMException ? `${reasonOf(e)} In the side panel Chrome does not ask: open Nostru in a tab.` : 'It did not work. Try again.');
    } finally {
      setBusy(false);
    }
  };
  const comeOn = (withCamera: boolean) => act(async () => {
    const [mine, during] = [seat.current, visit.current];
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true, ...(withCamera ? { video: CAMERA } : {}) });
    const [video, audio] = [stream.getVideoTracks()[0] ?? null, stream.getAudioTracks()[0] ?? null];
    if (!mine || seat.current !== mine || visit.current !== during) { for (const track of stream.getTracks()) track.stop(); return; } // they left while Chrome asked
    dark();
    camera.current = video;
    microphone.current = audio;
    for (const track of stream.getTracks()) watchEnd(track);
    setSees(!!video);
    setHears(!!audio);
    try { await mine.comeOn({ video, audio }); } catch (e) { dark(); throw e; }
  });
  const now = useRef(place);
  now.current = place;
  const stillOn = () => now.current === 'on'; // nobody took them off while Chrome asked
  const switchCamera = () => act(async () => {
    if (camera.current) {
      camera.current.stop();
      camera.current = null;
      setSees(false);
      await seat.current?.swap('video', null);
      return;
    }
    const [mine, during] = [seat.current, visit.current];
    const track = (await navigator.mediaDevices.getUserMedia({ video: CAMERA })).getVideoTracks()[0];
    if (!mine || seat.current !== mine || visit.current !== during || !stillOn()) { track.stop(); return; }
    camera.current = track;
    watchEnd(track);
    setSees(true);
    await mine.swap('video', track);
  });
  const switchMicrophone = () => act(async () => {
    if (!microphone.current) {
      const [mine, during] = [seat.current, visit.current];
      const track = (await navigator.mediaDevices.getUserMedia({ audio: true })).getAudioTracks()[0];
      if (!mine || seat.current !== mine || visit.current !== during || !stillOn()) { track.stop(); return; }
      microphone.current = track;
      watchEnd(track);
      setHears(true);
      await mine.swap('audio', track);
      return;
    }
    microphone.current.enabled = !microphone.current.enabled;
    setHears(microphone.current.enabled);
  });

  const problem = error && <p role="alert" className="w-full text-xs text-red-500">{error}</p>;
  if (place === 'invited') {
    return (
      <div role="status" className="w-full space-y-2 rounded-lg border border-accent/40 bg-accent/5 px-3 py-2">
        <p className="text-sm"><strong className="font-medium">{host}</strong> invites you on the screen. Everyone in the live will see and hear you.</p>
        <div className="flex flex-wrap gap-2">
          <button type="button" disabled={busy} onClick={() => void comeOn(true)} className={STRONG}><IconCamera size={14} /> Camera and microphone</button>
          <button type="button" disabled={busy} onClick={() => void comeOn(false)} className={PLAIN}><IconMicrophone size={14} /> Only the microphone</button>
          <button type="button" disabled={busy} onClick={() => seat.current?.raiseHand(false)} className={PLAIN}>Not now</button>
        </div>
        <p className="text-xs text-zinc-500">With headphones there is no echo.</p>
        {problem}
      </div>
    );
  }
  if (place === 'on') {
    return (
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" disabled={busy} aria-pressed={sees} onClick={() => void switchCamera()} className={sees ? STRONG : PLAIN}>{sees ? <IconCamera size={14} /> : <IconCameraOff size={14} />} Camera</button>
        <button type="button" disabled={busy} aria-pressed={hears} onClick={() => void switchMicrophone()} className={hears ? STRONG : PLAIN}>{hears ? <IconMicrophone size={14} /> : <IconMicrophoneOff size={14} />} Microphone</button>
        <button type="button" onClick={() => seat.current?.stepDown()} className={`${PILL} bg-red-600 text-white hover:bg-red-700`}>Leave the screen</button>
        {problem}
      </div>
    );
  }
  if (place === 'coming') return <span role="status" className="text-xs text-zinc-500">One moment...</span>;
  if (place === 'asked') {
    return (
      <span role="status" className="flex items-center gap-2 text-xs text-zinc-500">
        You asked {host} to come on the screen.
        <button type="button" onClick={() => seat.current?.raiseHand(false)} className="text-accent hover:underline">Take it back</button>
      </span>
    );
  }
  return (
    <span className="flex flex-wrap items-center gap-2">
      <button type="button" onClick={() => { setError(''); seat.current?.raiseHand(true); }} title="The host decides. Your camera stays off until you turn it on." className={PLAIN}><IconHandStop size={14} /> Ask to come on the screen</button>
      {problem}
    </span>
  );
}
