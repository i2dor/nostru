import { useCallback, useEffect, useRef, useState } from 'react';
import { IconDownload, IconFile, IconMicrophone } from '@tabler/icons-react';
import { openFile } from '../../core/dm/files';
import { kindOf, showsHere, sizeText } from '../../core/dm/kinds';
import { voiceOf } from '../../core/media/voice';
import type { SentFile } from '../../core/dm/types';
import { Lightbox } from '../components/Lightbox';

const MAX_ALONE = 10 * 1024 * 1024; // larger ones wait for a click

const ENDINGS: Record<string, string> = { 'image/jpeg': 'jpg', 'video/quicktime': 'mov', 'audio/mpeg': 'mp3', 'text/plain': 'txt', 'application/octet-stream': 'bin' };
const nameFor = ({ name, type }: SentFile) => name || `file.${ENDINGS[type] ?? type.split('/')[1].replace(/\W.*/, '')}`;

// A file from a private message. It comes encrypted from its server, which learns who asks for it, so what a stranger
// sent waits for a click, like everything that is not a picture.
export function SentFileView({ file, trusted }: { file: SentFile; trusted: boolean }) {
  const [url, setUrl] = useState<string | null>(null);
  const [state, setState] = useState<'waiting' | 'loading' | 'open'>('waiting');
  const [error, setError] = useState('');
  const [large, setLarge] = useState(false);
  const made = useRef<string | null>(null);
  const gone = useRef(false);
  const kind = kindOf(file.type);
  const here = showsHere(file.type);
  const voice = file.type.startsWith('audio/') ? voiceOf(file.name) : null;
  const alone = trusted && here && file.type.startsWith('image/') && (file.size ?? 0) <= MAX_ALONE;

  useEffect(() => {
    gone.current = false;
    return () => { gone.current = true; if (made.current) URL.revokeObjectURL(made.current); };
  }, []);

  const open = useCallback(async () => {
    setState('loading');
    setError('');
    try {
      const blob = await openFile(file);
      if (gone.current) return;
      made.current = URL.createObjectURL(blob);
      setUrl(made.current);
      setState('open');
    } catch (e) {
      if (gone.current) return;
      setError(e instanceof Error ? e.message : 'The file could not be opened.');
      setState('waiting');
    }
  }, [file]);
  // Only once it is on the screen, so that an old conversation does not fetch everything at once
  const place = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!alone || made.current || !place.current) return;
    const watch = new IntersectionObserver(seen => {
      if (!seen.some(s => s.isIntersecting)) return;
      watch.disconnect();
      void open();
    });
    watch.observe(place.current);
    return () => watch.disconnect();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [alone]);

  const save = url && (
    <a href={url} download={nameFor(file)} className="inline-flex items-center gap-1 text-xs text-accent hover:underline">
      <IconDownload size={13} /> {here ? 'Save' : `Save ${nameFor(file)}`}
    </a>
  );
  if (url && here) {
    return (
      <div className="space-y-1">
        {voice?.title && <p className="break-words text-xs font-medium">{voice.title}</p>}
        {file.type.startsWith('image/') ? (
          <button type="button" onClick={() => setLarge(true)} aria-label="Show the picture larger" className="block max-w-full cursor-zoom-in">
            <img src={url} alt="" className="rounded-xl max-h-72 max-w-full object-contain" />
          </button>
        )
          : file.type.startsWith('video/') ? <video src={url} controls className="rounded-xl max-h-72 max-w-full" />
          : <audio src={url} controls autoPlay className="max-w-full" />}
        {save}
        {large && <Lightbox pictures={[{ urls: [url], name: nameFor(file) }]} at={0} onClose={() => setLarge(false)} />}
      </div>
    );
  }
  return (
    <div ref={place} className="rounded-xl border border-zinc-200 dark:border-zinc-700 px-3 py-2 text-xs text-zinc-500">
      <p className="flex items-center gap-2 min-w-0">
        {voice ? <IconMicrophone size={16} className="shrink-0" /> : <IconFile size={16} className="shrink-0" />}
        <span className="min-w-0 break-words">{voice ? `${voice.title || 'Voice'}, ${voice.length}` : file.name || `A ${kind}`}{file.size ? `, ${sizeText(file.size)}` : ''}</span>
      </p>
      {error && <p role="alert" className="mt-1 text-red-500">{error}</p>}
      <p className="mt-1">
        {save || (
          <button type="button" onClick={() => void open()} disabled={state === 'loading'} className="text-accent hover:underline disabled:opacity-60">
            {state === 'loading' ? 'Getting it...' : error ? 'Try again' : here ? file.type.startsWith('audio/') ? 'Play it' : `Show the ${kind}` : 'Get the file'}
          </button>
        )}
      </p>
      {save && <p className="mt-1">Open only files from people you trust.</p>}
    </div>
  );
}
