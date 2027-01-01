import { useRef } from 'react';
import { IconPhotoPlus, IconX } from '@tabler/icons-react';
import { serverName } from '../../core/media/blossom';
import { isVideo } from '../../core/media/prepareVideo';
import type { Pictures } from './usePictures';

export function AttachButton({ pictures, disabled }: { pictures: Pictures; disabled?: boolean }) {
  const input = useRef<HTMLInputElement>(null);
  return (
    <>
      <input
        ref={input}
        type="file"
        accept="image/*,video/mp4,video/quicktime,video/webm,.mp4,.m4v,.mov,.webm"
        multiple
        hidden
        onChange={e => {
          pictures.add(Array.from(e.target.files ?? []));
          e.target.value = ''; // the same file can be chosen again
        }}
      />
      <button
        type="button"
        onClick={() => input.current?.click()}
        disabled={disabled}
        className="text-zinc-400 hover:text-accent disabled:opacity-40 transition-colors"
        aria-label="Add pictures or a video"
        title="Add pictures or a video"
      >
        <IconPhotoPlus size={17} />
      </button>
    </>
  );
}

export function PictureTray({ pictures, busy }: { pictures: Pictures; busy: boolean }) {
  const { items, note, servers, progress } = pictures;
  if (items.length === 0) return null;
  const videos = items.some(item => item.picture && isVideo(item.picture.type));
  const many = items.length > 1;
  const it = !videos ? (many ? 'the pictures go' : 'the picture goes') : !many ? 'the video goes' : 'the files go';
  return (
    <div className="space-y-2">
      {items.map(item => (
        <div key={item.id} className="space-y-1">
        <div className="flex items-center gap-2">
          {item.preview && item.picture && isVideo(item.picture.type)
            ? <video src={`${item.preview}#t=0.1`} muted playsInline controls preload="metadata" aria-label={item.name} className="h-24 max-w-[45%] shrink-0 rounded bg-black" />
            : item.preview
            ? <img src={item.preview} alt="" className="w-14 h-14 rounded object-cover bg-zinc-100 dark:bg-zinc-800 shrink-0" />
            : <span className="w-14 h-14 rounded bg-zinc-100 dark:bg-zinc-800 shrink-0" />}
          {item.error ? (
            <p role="alert" className="flex-1 min-w-0 text-xs text-red-500 break-words">{item.name}: {item.error}</p>
          ) : (
            <input
              value={item.alt}
              onChange={e => pictures.describe(item.id, e.target.value)}
              disabled={busy}
              maxLength={500}
              placeholder={!item.picture ? 'Preparing...' : `What is in the ${isVideo(item.picture.type) ? 'video' : 'picture'}, for people who cannot see it`}
              aria-label={`Describe ${item.name}`}
              className="flex-1 min-w-0 px-2 py-1.5 text-xs rounded border border-zinc-200 dark:border-zinc-700 bg-transparent focus:outline-none focus:ring-1 focus:ring-accent"
            />
          )}
          <button
            type="button"
            onClick={() => pictures.remove(item.id)}
            disabled={busy}
            className="text-zinc-400 hover:text-red-500 disabled:opacity-40 transition-colors shrink-0"
            aria-label={`Take out ${item.name}`}
          >
            <IconX size={14} />
          </button>
        </div>
        {item.hint && <p className="text-xs leading-relaxed text-amber-600 dark:text-amber-400">{item.hint}</p>}
        {progress?.id === item.id && (
          <div className="flex items-center gap-2 text-xs text-zinc-500">
            <div role="progressbar" aria-label={`Sending ${item.name}`} aria-valuenow={Math.round(progress.part * 100)} className="h-1.5 flex-1 overflow-hidden rounded-full bg-zinc-200 dark:bg-zinc-700">
              <div className="h-full bg-accent transition-[width]" style={{ width: `${progress.part * 100}%` }} />
            </div>
            <span className="tabular-nums">{progress.part < 1 ? `${Math.round(progress.part * 100)}%` : 'Almost there...'}</span>
            {progress.part < 1 && <button type="button" onClick={pictures.stop} className="text-accent hover:underline">Stop</button>}
          </div>
        )}
        </div>
      ))}
      {items.some(item => item.alt.trim()) && (
        <label className="flex items-center gap-2 text-xs text-zinc-500 dark:text-zinc-400">
          <input
            type="checkbox"
            checked={pictures.showAlt}
            onChange={e => void pictures.setShowAlt(e.target.checked)}
            disabled={busy}
            className="accent-accent shrink-0"
          />
          <span>Show the description in the post too</span>
        </label>
      )}
      {note && <p className="text-xs text-amber-600 dark:text-amber-400">{note}</p>}
      <p className="text-xs text-zinc-400 leading-relaxed">
        {servers
          ? `When you post, ${it} to ${servers.map(serverName).join(', ')}, where everyone can see ${many ? 'them' : 'it'}. `
          : 'Looking for your picture servers... '}
        The place, the time and the camera are taken out of the file.
        {videos && ' Keep Nostru open until the video is there.'}
      </p>
    </div>
  );
}
