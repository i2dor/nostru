import { useEffect, useState } from 'react';
import { IconBroadcast } from '@tabler/icons-react';
import { MOST_VIEWERS } from '../../core/live/host';
import { openInTab } from '../../core/openPages';
import { askToGoLive, isOnAir } from '../../core/store/onAir';
import { useRemoteSession } from '../context/AccountContext';
import { useNav } from '../context/NavContext';
import { useFollows } from '../feed/hooks';
import { useName } from './names';
import { LONGEST_TITLE, Preview, Switches } from './OwnScreen';
import { goLive, leaveStudio, useStudio, type Step } from './studio';

const BUTTON = 'flex items-center gap-1.5 rounded-full bg-accent px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-accent/90 disabled:opacity-40';

function Start({ pubkey }: { pubkey: string }) {
  const { push } = useNav();
  const studio = useStudio();
  const name = useName(pubkey);
  const { list, uncertain, retry } = useFollows(pubkey);
  const [title, setTitle] = useState('');
  const phone = useRemoteSession() !== null; // the key is there
  const [busy, setBusy] = useState(false);
  const [step, setStep] = useState<Step | null>(null);
  const [error, setError] = useState('');
  const [ask, setAsk] = useState(true); // others can knock
  const others = list?.filter(p => p !== pubkey) ?? [];
  const nobody = others.length === 0 && !(ask && list);
  const sends = studio.picture !== 'none' || studio.microphone;

  useEffect(() => leaveStudio, []);

  const start = async () => {
    if (busy || !sends || nobody) return;
    setBusy(true);
    setError('');
    try {
      if (await isOnAir()) { setError('You are already live in another tab.'); return; }
      push({ view: 'live', event: await goLive(title.trim() || `${name} is live`, others, setStep, ask) });
    } catch (e) {
      setError(e instanceof Error && e.message ? e.message : 'No relay took the announcement.');
    } finally {
      setBusy(false);
      setStep(null);
    }
  };

  return (
    <div className="space-y-4">
      <div className="aspect-video max-h-[45vh] w-full overflow-hidden rounded-xl bg-black"><Preview /></div>
      <Switches />
      <input value={title} maxLength={LONGEST_TITLE} onChange={e => setTitle(e.target.value)} placeholder="What is it about?" aria-label="The title of your live"
        className="w-full rounded-lg bg-zinc-100 px-3 py-2 text-sm focus:outline-none placeholder:text-zinc-400 dark:bg-zinc-800" />
      <label className="flex items-start gap-2 text-sm">
        <input type="checkbox" checked={ask} onChange={e => setAsk(e.target.checked)} disabled={busy} className="mt-0.5 shrink-0 accent-accent" />
        <span>Others can ask to come in <span className="block text-xs text-zinc-500">You see who asks, and press Let in or No. They learn nothing about your computer before that.</span></span>
      </label>
      <ul className="list-disc space-y-1 pl-4 text-xs leading-relaxed text-zinc-500">
        <li>
          {list === null
            ? uncertain ? <>Your relays did not say whom you follow. <button type="button" onClick={retry} className="text-accent hover:underline">Look again</button></> : 'One moment...'
            : others.length === 0 ? (ask ? 'You follow nobody yet, so you let everyone in yourself.' : 'Only people that you follow can watch, and you follow nobody yet.')
            : <>The <strong>{others.length.toLocaleString()}</strong> people that you follow come in at once, {MOST_VIEWERS} at a time. They need Nostru.</>}
        </li>
        <li>Everyone on Nostr can see the title, that you are live, and the chat.</li>
        <li>The video goes straight from your computer to each viewer. Whoever watches can learn your internet address.</li>
        <li>Keep this tab open. When you close it, the live is over. Nothing is recorded by Nostru.</li>
      </ul>
      {error && <p role="alert" className="text-xs text-red-500">{error}</p>}
      <button type="button" onClick={() => void start()} disabled={busy || !sends || nobody} className={BUTTON}>
        <IconBroadcast size={16} /> {!busy ? 'Go live' : step === 'sending' ? 'Telling the relays...' : step === 'signing' && phone ? 'Waiting for your phone...' : 'One moment...'}
      </button>
      {!sends && <p className="text-xs text-zinc-400">First turn on the camera, the microphone or the screen.</p>}
    </div>
  );
}

export function GoLive({ pubkey, narrow }: { pubkey: string; narrow: boolean }) {
  const { push, pop } = useNav();
  const { onAir } = useStudio();
  return (
    <div className="h-full overflow-y-auto px-4 py-4">
      <h1 className="pb-3 text-sm font-semibold">Go live</h1>
      {narrow ? (
        <div className="space-y-3 text-sm">
          <p className="text-zinc-500">A live needs a tab: Chrome does not ask for the camera in the side panel.</p>
          <button type="button" onClick={() => { void askToGoLive().then(openInTab); pop(); }} className={BUTTON}>Go on in a tab</button>
        </div>
      ) : onAir ? (
        <div className="space-y-3 text-sm">
          <p>You are live.</p>
          <button type="button" onClick={() => push({ view: 'live', event: onAir.event })} className={BUTTON}>Show it</button>
        </div>
      ) : <Start key={pubkey} pubkey={pubkey} />}
    </div>
  );
}
