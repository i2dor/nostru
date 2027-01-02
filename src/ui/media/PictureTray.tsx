import { useRef } from 'react';
import { IconMicrophone, IconPhotoPlus, IconX } from '@tabler/icons-react';
import { serverName, voiceServers } from '../../core/media/blossom';
import { isVideo } from '../../core/media/prepareVideo';
import { isSound, voiceOf } from '../../core/media/voice';
import { UploadBar } from '../drafts/UploadBar';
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

// later: the post waits for its videos by itself, also with Nostru closed
export function PictureTray({ pictures, busy, later = false }: { pictures: Pictures; busy: boolean; later?: boolean }) {
  const { items, note, servers, progress, hasVideo, hasVoice, onlyVoice } = pictures;
  if (items.length === 0) return null;
  const many = items.length > 1;
  const it = onlyVoice ? 'the recording goes' : hasVoice ? 'the files go' : !hasVideo ? (many ? 'the pictures go' : 'the picture goes') : !many ? 'the video goes' : 'the files go';
  return (
    <div className="space-y-2">
      {items.map(item => (
        <div key={item.id} className="space-y-1">
        {item.preview && item.picture && isSound(item.picture.type) && (
          <div className="flex items-center gap-2 text-xs text-zinc-400">
            <IconMicrophone size={16} className="shrink-0" />
            <audio src={item.preview} controls aria-label="Your recording" className="h-9 min-w-0 flex-1" />
            <span className="shrink-0 tabular-nums">{voiceOf(item.name)?.length}</span>
          </div>
        )}
        <div className="flex items-center gap-2">
          {item.picture && isSound(item.picture.type) ? null : item.preview && item.picture && isVideo(item.picture.type)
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
              placeholder={!item.picture ? 'Preparing...' : isSound(item.picture.type) ? 'What you say, for people who cannot listen' : `What is in the ${isVideo(item.picture.type) ? 'video' : 'picture'}, for people who cannot see it`}
              aria-label={item.picture && isSound(item.picture.type) ? 'What you say' : `Describe ${item.name}`}
              className="flex-1 min-w-0 px-2 py-1.5 text-xs rounded border border-zinc-200 dark:border-zinc-700 bg-transparent focus:outline-none focus:ring-1 focus:ring-accent"
            />
          )}
          <button
            type="button"
            onClick={() => pictures.remove(item.id)}
            disabled={busy}
            className="text-zinc-400 hover:text-red-500 disabled:opacity-40 transition-colors shrink-0"
            aria-label={item.picture && isSound(item.picture.type) ? 'Take out the recording' : `Take out ${item.name}`}
          >
            <IconX size={14} />
          </button>
        </div>
        {item.hint && <p className="text-xs leading-relaxed text-amber-600 dark:text-amber-400">{item.hint}</p>}
        {progress?.id === item.id && (
          <UploadBar part={progress.part} onStop={pictures.stop} />
        )}
        </div>
      ))}
      {items.some(item => item.alt.trim() && !(item.picture && isSound(item.picture.type))) && (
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
      {items.some(item => !item.error) && <p className="text-xs text-zinc-400 leading-relaxed">
        {servers
          ? `When you post, ${it} to ${servers.map(serverName).join(', ')}${hasVoice ? `, or to ${voiceServers(servers).map(serverName).join(' and ')} if those do not take the recording` : ''}, where everyone can ${onlyVoice ? 'listen to it' : `see ${many ? 'them' : 'it'}`}. `
          : 'Looking for your picture servers... '}
        {!onlyVoice && 'The place, the time and the camera are taken out of the file.'}
        {hasVideo && (later ? ' You can close Nostru then: the post goes out by itself once the video is there.' : ' Keep Nostru open until the video is there.')}
      </p>}
    </div>
  );
}
