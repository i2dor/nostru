import { useEffect, useRef, useState } from 'react';
import { IconMicrophone, IconPlayerStopFilled, IconX } from '@tabler/icons-react';
import { clock } from '../../core/clip/video';
import { openInTab } from '../../core/openPages';
import { markRecorded, soundType, voiceName } from '../../core/media/voice';

const LONGEST_S = 10 * 60;
const BITS = 32_000; // a second; ten minutes are then about 2.5 MB

// Records a voice message. It becomes a file like any other, which is encrypted before it leaves this computer.
// onRecording: nothing can be sent meanwhile. longest: seconds, after which it stops by itself
export function VoiceButton({ onVoice, onRecording, disabled, onBlocked, longest = LONGEST_S }: { onVoice: (file: File) => void; onRecording: (on: boolean) => void; disabled?: boolean; onBlocked?: () => void; longest?: number }) {
  const [since, setSince] = useState<number | null>(null);
  const [now, setNow] = useState(0);
  const [problem, setProblem] = useState<'panel' | 'refused' | 'none' | null>(null);
  const recorder = useRef<MediaRecorder | null>(null);
  const wanted = useRef(true); // false: what was recorded is thrown away
  const here = useRef(true);

  const close = () => { for (const track of recorder.current?.stream.getTracks() ?? []) track.stop(); recorder.current = null; };
  useEffect(() => {
    here.current = true;
    return () => { // the microphone never stays on behind another screen
      here.current = false;
      wanted.current = false;
      if (recorder.current?.state === 'recording') recorder.current.stop();
      close();
    };
  }, []);
  useEffect(() => { onRecording(since !== null); }, [since, onRecording]);
  useEffect(() => {
    if (since === null) return;
    const timer = setInterval(() => {
      setNow(Date.now());
      if (Date.now() - since >= longest * 1000) recorder.current?.stop();
    }, 250);
    return () => clearInterval(timer);
  }, [since, longest]);

  const asking = useRef(false); // a second click meanwhile would leave a microphone on that nothing turns off
  const start = async () => {
    if (asking.current || recorder.current) return;
    asking.current = true;
    setProblem(null);
    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch (e) {
      const name = e instanceof DOMException ? e.name : '';
      const inTab = !!await chrome.tabs.getCurrent().catch(() => undefined);
      setProblem(name === 'NotAllowedError' ? (inTab ? 'refused' : 'panel') : 'none');
      return;
    } finally {
      asking.current = false;
    }
    const type = soundType(t => MediaRecorder.isTypeSupported(t));
    if (!here.current || !type) { for (const track of stream.getTracks()) track.stop(); return; }
    const made = new MediaRecorder(stream, { mimeType: type, audioBitsPerSecond: BITS });
    const pieces: Blob[] = [];
    const begun = Date.now();
    wanted.current = true;
    recorder.current = made;
    made.ondataavailable = e => { if (e.data.size > 0) pieces.push(e.data); };
    made.onstop = () => {
      close();
      if (!here.current) return;
      setSince(null);
      const plain = type.split(';')[0];
      if (wanted.current && pieces.length > 0) onVoice(markRecorded(new File(pieces, voiceName(plain, (Date.now() - begun) / 1000), { type: plain })));
    };
    made.start(1000);
    setNow(begun);
    setSince(begun);
  };

  if (since !== null) {
    return (
      <span role="group" aria-label="Recording" className="flex items-center gap-1.5 text-xs text-red-600 dark:text-red-400">
        <span className="h-2 w-2 shrink-0 animate-pulse rounded-full bg-red-500" />
        <span role="timer" className="tabular-nums">{clock(Math.max(0, Math.floor((now - since) / 1000)))}{longest < LONGEST_S && ` of ${clock(longest)}`}</span>
        <button type="button" onClick={() => recorder.current?.stop()} aria-label="Done" title="Done" className="rounded-full bg-red-500 p-1 text-white hover:bg-red-600"><IconPlayerStopFilled size={12} /></button>
        <button type="button" onClick={() => { wanted.current = false; recorder.current?.stop(); }} aria-label="Throw it away" title="Throw it away" className="text-zinc-400 hover:text-red-500"><IconX size={15} /></button>
      </span>
    );
  }
  return (
    <span className="relative flex">
      <button type="button" onClick={onBlocked ?? (() => void start())} disabled={disabled} aria-label="Record your voice" title="Record your voice" className="text-zinc-400 transition-colors hover:text-accent disabled:opacity-40">
        <IconMicrophone size={17} />
      </button>
      {problem && (
        <span role="alert" className="absolute bottom-full left-0 z-50 mb-2 w-60 space-y-1.5 rounded-xl border border-zinc-200 bg-white p-2.5 text-xs text-zinc-600 shadow-lg dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-300">
          <span className="block leading-relaxed">
            {problem === 'panel' ? 'Chrome asks about the microphone only in a tab. Open Nostru in a tab once, press the microphone there and allow it. After that it works here too.'
              : problem === 'refused' ? 'Chrome did not get your permission. Press the sign at the left of its address bar to change that.'
              : 'Nostru found no microphone that it can use.'}
          </span>
          <span className="flex gap-3">
            {problem === 'panel' && <button type="button" onClick={() => { setProblem(null); void openInTab(); }} className="text-accent hover:underline">Open in a tab</button>}
            <button type="button" onClick={() => setProblem(null)} className="text-zinc-400 hover:underline">Close</button>
          </span>
        </span>
      )}
    </span>
  );
}
