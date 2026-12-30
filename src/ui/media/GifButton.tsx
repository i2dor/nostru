import { useEffect, useRef, useState, type ReactNode } from 'react';
import { IconGif, IconX } from '@tabler/icons-react';
import { dropGif, getGifs, GIFS_KEY, keepGif } from '../../core/store/gifs';

function Collection({ onPick }: { onPick: (gif: string) => void }) {
  const [gifs, setGifs] = useState<string[] | null>(null);
  const [address, setAddress] = useState('');
  const [error, setError] = useState('');
  const box = useRef<HTMLDivElement>(null);
  // Near the edge of the panel, what is written moves up until the whole box shows
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { if (gifs) box.current?.parentElement?.scrollIntoView({ block: 'nearest' }); }, [gifs === null]);
  useEffect(() => {
    const load = () => { void getGifs().then(setGifs); };
    const onStored = (c: Record<string, chrome.storage.StorageChange>) => { if (GIFS_KEY in c) load(); };
    load();
    chrome.storage.local.onChanged.addListener(onStored);
    return () => chrome.storage.local.onChanged.removeListener(onStored);
  }, []);
  const add = async () => {
    setError('');
    if (await keepGif(address.trim())) setAddress('');
    else setError('This is not the address of a GIF. It starts with https:// and ends in .gif');
  };
  return (
    <div ref={box}>
      {gifs?.length ? (
        <div className="grid grid-cols-3 gap-1 max-h-56 overflow-y-auto">
          {gifs.map(gif => (
            <div key={gif} className="group/gif relative">
              <button type="button" onClick={() => onPick(gif)} title={gif} className="block w-full h-20 rounded overflow-hidden bg-zinc-100 dark:bg-zinc-800">
                <img src={gif} alt="" loading="lazy" referrerPolicy="no-referrer" className="w-full h-full object-cover" />
              </button>
              <button type="button" onClick={() => void dropGif(gif)} aria-label="Remove this GIF" title="Remove this GIF"
                className="absolute top-0.5 right-0.5 p-0.5 rounded-full bg-black/70 text-white opacity-0 group-hover/gif:opacity-100 focus:opacity-100">
                <IconX size={11} />
              </button>
            </div>
          ))}
        </div>
      ) : (
        <p className="text-xs text-zinc-400 leading-relaxed">
          Your GIFs come here. Right-click one on any page, or in a post, and choose <strong>Keep this GIF in Nostru</strong>.
        </p>
      )}
      <form onSubmit={e => { e.preventDefault(); e.stopPropagation(); void add(); }} className="flex gap-2 mt-2">
        <input value={address} onChange={e => setAddress(e.target.value)} placeholder="Or paste the address of a GIF" aria-label="Address of a GIF"
          className="flex-1 min-w-0 px-2 py-1 text-xs rounded border border-zinc-200 dark:border-zinc-700 bg-transparent focus:outline-none focus:ring-1 focus:ring-accent" />
        <button type="submit" disabled={!address.trim()} className="text-xs text-accent hover:underline disabled:opacity-40">Add</button>
      </form>
      {error && <p role="alert" className="mt-1 text-xs text-red-500">{error}</p>}
    </div>
  );
}

// The user's own collection. It opens right next to the button, in the place where the user writes, not over the page.
// Around a row of buttons: `children` gets the button to put in it, and the box stands under the row, or above it.
export function WithGifs({ onPick, disabled, above, children }: {
  onPick: (gif: string) => void;
  disabled?: boolean;
  above?: boolean;
  children: (button: ReactNode) => ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const row = children(
    <button type="button" onClick={() => setOpen(o => !o)} disabled={disabled} aria-label="Add a GIF" title="Add a GIF" aria-expanded={open}
      className={`${open ? 'text-accent' : 'text-zinc-400'} hover:text-accent disabled:opacity-40 transition-colors`}>
      <IconGif size={19} />
    </button>,
  );
  const box = open && (
    <div className={`p-2.5 rounded-lg border border-accent/50 bg-white dark:bg-zinc-900 ${above ? 'mb-2' : ''}`}
      onKeyDown={e => { if (e.key === 'Escape') { e.stopPropagation(); setOpen(false); } }}>
      <Collection onPick={gif => { setOpen(false); onPick(gif); }} />
    </div>
  );
  return <>{above && box}{row}{!above && box}</>;
}
