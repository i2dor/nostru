import { useEffect, useRef, useState } from 'react';
import { IconPhotoPlus } from '@tabler/icons-react';
import { useNDK } from '../../core/ndk';
import { serverName, uploadPicture } from '../../core/media/blossom';
import { preparePicture } from '../../core/media/prepare';
import { safeUrl } from '../../core/events/media';
import { useMediaServers } from './usePictures';

interface Props {
  pubkey: string;
  what: 'avatar' | 'banner';
  url: string;
  busy: boolean; // the profile is being saved, or another picture is on its way
  onBusy: (busy: boolean) => void;
  onUrl: (url: string) => void;
}

// Below the address of the avatar or the banner: a picture from the computer, cleaned like one of a post, goes to the
// picture servers of the account and its address goes into the field. The profile changes only with Save.
export function PictureField({ pubkey, what, url, busy, onBusy, onUrl }: Props) {
  const { ndk } = useNDK();
  const servers = useMediaServers(pubkey, true);
  const input = useRef<HTMLInputElement>(null);
  const here = useRef(true);
  const onWay = useRef(false);
  const saved = useRef(url); // shown small, like a picture that was just sent; an address that is being typed is not asked for
  const [working, setWorking] = useState(false);
  const [added, setAdded] = useState('');
  const [error, setError] = useState('');
  useEffect(() => {
    here.current = true;
    return () => { here.current = false; if (onWay.current) onBusy(false); }; // closed while a picture is on its way
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const take = async (file: File) => {
    if (!ndk || !servers || busy) return;
    onWay.current = true; setWorking(true); onBusy(true); setError(''); setAdded('');
    try {
      const picture = await preparePicture(file);
      const { urls } = await uploadPicture(ndk, picture, servers);
      if (!here.current) return; // the editor was closed meanwhile
      onUrl(urls[0]);
      setAdded(urls[0]);
    } catch (err) {
      if (here.current) setError(err instanceof Error ? err.message : 'The picture could not be sent.');
    } finally {
      onWay.current = false;
      if (here.current) { setWorking(false); onBusy(false); }
    }
  };

  const shown = url === saved.current || url === added ? safeUrl(url) : null;
  return (
    <div className="mt-1 space-y-1">
      <div className="flex items-center gap-2">
        {shown && <img key={shown} src={shown} alt="" className={`${what === 'avatar' ? 'h-9 w-9 rounded-full' : 'h-9 w-[6.75rem] rounded'} shrink-0 bg-zinc-100 object-cover dark:bg-zinc-800`} onError={e => { e.currentTarget.style.visibility = 'hidden'; }} />}
        <input
          ref={input}
          type="file"
          accept="image/*"
          hidden
          onChange={e => {
            const file = e.target.files?.[0];
            e.target.value = ''; // the same file can be chosen again
            if (file) void take(file);
          }}
        />
        <button
          type="button"
          onClick={() => input.current?.click()}
          disabled={busy || !ndk || !servers}
          className="flex items-center gap-1.5 rounded-full border border-zinc-300 px-3 py-1.5 text-xs font-medium text-zinc-600 transition-colors hover:border-accent hover:text-accent disabled:opacity-50 dark:border-zinc-600 dark:text-zinc-300"
        >
          <IconPhotoPlus size={14} /> {working ? 'Sending...' : what === 'avatar' ? 'Upload avatar' : 'Upload banner'}
        </button>
      </div>
      {error
        ? <p role="alert" className="break-words text-xs text-red-500">{error}</p>
        : added && added === url
          ? <p role="status" className="text-xs text-zinc-500 dark:text-zinc-400">The picture is ready. Press Save to put it on your profile.</p>
          : <p className="text-xs leading-relaxed text-zinc-400">
              {what === 'avatar' ? 'Square, shown as a circle.' : 'Three times as wide as it is high.'}
              {servers ? ` It goes to ${servers.map(serverName).join(', ')}, where everyone can see it.` : ''}
            </p>}
    </div>
  );
}
