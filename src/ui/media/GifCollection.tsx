import { useEffect, useState } from 'react';
import { IconX } from '@tabler/icons-react';
import { dropGif, getGifs, GIFS_KEY, keepGif } from '../../core/store/gifs';

export function GifCollection({ onPick }: { onPick: (gif: string) => void }) {
  const [gifs, setGifs] = useState<string[] | null>(null);
  const [address, setAddress] = useState('');
  const [error, setError] = useState('');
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
    <>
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
    </>
  );
}
