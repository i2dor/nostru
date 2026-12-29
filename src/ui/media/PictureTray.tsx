import { useRef } from 'react';
import { IconPhotoPlus, IconX } from '@tabler/icons-react';
import { serverName } from '../../core/media/blossom';
import type { Pictures } from './usePictures';

export function AttachButton({ pictures, disabled }: { pictures: Pictures; disabled?: boolean }) {
  const input = useRef<HTMLInputElement>(null);
  return (
    <>
      <input
        ref={input}
        type="file"
        accept="image/*"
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
        aria-label="Add pictures"
        title="Add pictures"
      >
        <IconPhotoPlus size={17} />
      </button>
    </>
  );
}

export function PictureTray({ pictures, busy }: { pictures: Pictures; busy: boolean }) {
  const { items, note, servers } = pictures;
  if (items.length === 0) return null;
  return (
    <div className="space-y-2">
      {items.map(item => (
        <div key={item.id} className="flex items-center gap-2">
          {item.preview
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
              placeholder={item.picture ? 'What is in the picture, for people who cannot see it' : 'Preparing...'}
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
          ? `When you post, ${items.length === 1 ? 'the picture goes' : 'the pictures go'} to ${servers.map(serverName).join(', ')}, where everyone can see ${items.length === 1 ? 'it' : 'them'}. `
          : 'Looking for your picture servers... '}
        The place, the time and the camera are taken out of the file.
      </p>
    </div>
  );
}
