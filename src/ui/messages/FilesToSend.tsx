import { useCallback, useEffect, useRef, useState } from 'react';
import { IconFile, IconMicrophone, IconPaperclip, IconX } from '@tabler/icons-react';
import { MAX_FILE, type FileToSend } from '../../core/dm/files';
import { kindOf, sizeText } from '../../core/dm/kinds';
import { voiceOf, withTitle } from '../../core/media/voice';
import { pictureType } from '../../core/media/clean';
import { preparePicture } from '../../core/media/prepare';
import { serverName, serversForFiles } from '../../core/media/blossom';

const MAX_FILES = 5;

export interface Waiting { id: number; name: string; file?: FileToSend; preview?: string; error?: string }

// Pictures lose the place, the time and the camera. Other files go out as they are.
async function prepare(file: File): Promise<FileToSend> {
  const start = new Uint8Array(await file.slice(0, 64).arrayBuffer());
  if (pictureType(start) || /^image\/hei[cf]$/.test(file.type)) {
    const { bytes, type, width, height } = await preparePicture(file);
    return { bytes, type, width, height };
  }
  if (file.size === 0) throw new Error('This file is empty.');
  if (file.size > MAX_FILE) throw new Error(`This file has ${sizeText(file.size)}. Free servers take up to ${sizeText(MAX_FILE)}.`);
  return { bytes: new Uint8Array(await file.arrayBuffer()), type: file.type || 'application/octet-stream', name: file.name };
}

let lastId = 0;

// The files of a message that is being written. They stay on the device until it goes out.
export function useFilesToSend() {
  const [items, setItems] = useState<Waiting[]>([]);
  const [note, setNote] = useState('');
  const previews = useRef(new Set<string>());
  const clear = useCallback(() => {
    for (const url of previews.current) URL.revokeObjectURL(url);
    previews.current.clear();
    setItems([]);
    setNote('');
  }, []);
  useEffect(() => clear, [clear]);

  const add = useCallback((files: File[]) => {
    const room = Math.max(0, MAX_FILES - items.length);
    setNote(files.length > room ? `A message takes up to ${MAX_FILES} files.` : '');
    for (const file of files.slice(0, room)) {
      const id = ++lastId;
      setItems(list => [...list, { id, name: file.name }]);
      const change = (part: Partial<Waiting>) => setItems(list => list.map(item => (item.id === id ? { ...item, ...part } : item)));
      prepare(file).then(ready => {
        const preview = (ready.type.startsWith('image/') && ready.width) || voiceOf(ready.name) ? URL.createObjectURL(new Blob([ready.bytes], { type: ready.type })) : undefined;
        if (preview) previews.current.add(preview);
        change({ file: ready, preview });
      }).catch((e: unknown) => change({ error: e instanceof Error ? e.message : 'This file cannot be opened.' }));
    }
  }, [items.length]);
  const remove = useCallback((id: number) => setItems(list => list.filter(item => item.id !== id)), []);
  // The title of a recording. Without one it is called a voice.
  const name = useCallback((id: number, title: string) => setItems(list => list.map(item => {
    if (item.id !== id) return item;
    const named = withTitle(item.name, title);
    return { ...item, name: named, ...(item.file ? { file: { ...item.file, name: named } } : {}) };
  })), []);
  return { items, note, add, remove, name, clear, ready: items.every(item => item.file) };
}

export function FileButton({ onFiles, disabled, onBlocked }: { onFiles: (files: File[]) => void; disabled?: boolean; onBlocked?: () => void }) {
  const input = useRef<HTMLInputElement>(null);
  return (
    <>
      <input ref={input} type="file" multiple hidden
        onChange={e => {
          onFiles(Array.from(e.target.files ?? []));
          e.target.value = ''; // the same file can be chosen again
        }} />
      <button type="button" onClick={onBlocked ?? (() => input.current?.click())} disabled={disabled} aria-label="Add a file" title="Add a file"
        className="text-zinc-400 hover:text-accent disabled:opacity-40 transition-colors">
        <IconPaperclip size={17} />
      </button>
    </>
  );
}

// It keeps what was typed, also the spaces that the name of a file leaves out
function VoiceTitle({ onName, disabled }: { onName: (title: string) => void; disabled: boolean }) {
  const [title, setTitle] = useState('');
  return (
    <input value={title} onChange={e => { setTitle(e.target.value); onName(e.target.value); }} disabled={disabled} maxLength={60} placeholder="Name it, if you like" aria-label="Name of the recording"
      className="min-w-0 flex-1 rounded bg-transparent px-1 py-0.5 text-sm outline-none placeholder:text-zinc-400 focus:ring-1 focus:ring-accent" />
  );
}

export function FileTray({ files, servers, busy, onlyMe }: { files: ReturnType<typeof useFilesToSend>; servers: string[] | null; busy: boolean; onlyMe?: boolean }) {
  const { items, note, remove, name: setName } = files;
  if (items.length === 0) return null;
  const asItIs = items.find(item => item.file && !item.preview);
  return (
    <div className="mb-2 space-y-1.5">
      {items.map(({ id, name, file, preview, error }) => (voiceOf(name) && preview ? (
        <div key={id} className="space-y-1 rounded-xl border border-zinc-200 p-2 text-xs dark:border-zinc-700">
          <div className="flex items-center gap-2">
            <IconMicrophone size={16} className="shrink-0 text-zinc-400" />
            <VoiceTitle onName={title => setName(id, title)} disabled={busy} />
            <span className="shrink-0 tabular-nums text-zinc-400">{voiceOf(name)!.length}</span>
            <button type="button" onClick={() => remove(id)} disabled={busy} aria-label="Take out the recording" title="Take it out" className="shrink-0 text-zinc-400 hover:text-red-500 disabled:opacity-40"><IconX size={14} /></button>
          </div>
          <audio src={preview} controls className="h-9 w-full" />
        </div>
      ) : (
        <div key={id} className="flex items-center gap-2 text-xs">
          {preview ? <img src={preview} alt="" className="w-12 h-12 rounded object-cover shrink-0" />
            : <span className="w-12 h-12 rounded bg-zinc-100 dark:bg-zinc-800 flex items-center justify-center shrink-0 text-zinc-400"><IconFile size={18} /></span>}
          <span className={`flex-1 min-w-0 break-words ${error ? 'text-red-500' : 'text-zinc-500'}`} role={error ? 'alert' : undefined}>
            {name || 'File'}{error ? `: ${error}` : file ? `, ${sizeText(file.bytes.length)}` : ': preparing...'}
          </span>
          <button type="button" onClick={() => remove(id)} disabled={busy} aria-label={`Take out ${name}`} className="shrink-0 text-zinc-400 hover:text-red-500 disabled:opacity-40"><IconX size={14} /></button>
        </div>
      )))}
      {note && <p className="text-xs text-amber-600 dark:text-amber-400">{note}</p>}
      <p className="text-xs text-zinc-400 leading-relaxed">
        {servers ? `Encrypted here before ${items.length === 1 ? 'it goes' : 'they go'} to ${serversForFiles(servers).slice(0, 2).map(serverName).join(' and ')}, or to another server if those refuse. Only ${onlyMe ? 'you' : 'the people in this conversation'} can open ${items.length === 1 ? 'it' : 'them'}.` : 'Looking for your file servers...'}
        {asItIs && ` A ${kindOf(asItIs.file!.type)} goes out as it is, with whatever it says about you.`}
      </p>
    </div>
  );
}
