import { useEffect, useRef, useState } from 'react';
import { IconPhotoOff } from '@tabler/icons-react';
import type { NDKEvent } from '@nostr-dev-kit/ndk';
import { mediaOf, shape, type MediaFile } from '../../core/events/media';

function Missing({ url, what }: { url?: string; what: string }) {
  return (
    <p className="flex items-center gap-1.5 text-xs text-zinc-400">
      <IconPhotoOff size={13} className="shrink-0" />
      <span>{what}</span>
      {url && (
        <a href={url} target="_blank" rel="noopener noreferrer" onClick={e => e.stopPropagation()} className="text-accent hover:underline shrink-0">Open the link</a>
      )}
    </p>
  );
}

export function Picture({ file, onClick }: { file: MediaFile; onClick?: (url: string) => void }) {
  const [tried, setTried] = useState(0);
  const url = file.urls[tried];
  if (!url) return <Missing url={file.urls[0]} what="This picture is no longer on its server." />;
  const img = (
    <img
      key={url}
      src={url}
      alt={file.alt ?? ''}
      title={file.alt}
      loading="lazy"
      style={shape(file, 32)}
      className={`rounded-lg max-h-[32rem] max-w-full object-contain bg-zinc-100 dark:bg-zinc-800 ${onClick ? 'cursor-zoom-in' : ''}`}
      onError={() => setTried(n => n + 1)}
    />
  );
  if (!onClick) return img;
  return <button onClick={e => { e.stopPropagation(); onClick(url); }} className="block w-full text-left">{img}</button>;
}

export function Video({ file }: { file: MediaFile }) {
  const ref = useRef<HTMLVideoElement>(null);
  const [failed, setFailed] = useState(false);

  // A video that was scrolled away stops, unless it plays in its own small window
  useEffect(() => {
    const video = ref.current;
    if (!video) return;
    const watch = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting && !video.paused && document.pictureInPictureElement !== video) video.pause();
    });
    watch.observe(video);
    return () => watch.disconnect();
  }, [failed]);

  if (failed) return <Missing url={file.urls[0]} what="This video cannot be played here." />;
  return (
    <video
      ref={ref}
      controls
      playsInline
      poster={file.poster}
      preload={file.poster ? 'none' : 'metadata'}
      aria-label={file.alt}
      style={shape(file, 24)}
      className="rounded-lg max-h-[24rem] max-w-full bg-black"
      onClick={e => e.stopPropagation()}
    >
      {file.urls.map((url, i) => (
        // Chrome goes to the next address when one fails. After the last one there is nothing left to try.
        <source key={url} src={url} onError={i === file.urls.length - 1 ? () => setFailed(true) : undefined} />
      ))}
    </video>
  );
}

// The title and the files of a picture or video post. Shows nothing for posts of other kinds.
export function MediaFiles({ event, onImageClick }: { event: NDKEvent; onImageClick?: (url: string) => void }) {
  const media = mediaOf(event);
  if (!media) return null;
  const isPicture = event.kind === 20;
  return (
    <div className="space-y-2 pb-1">
      {media.title && <p className="text-sm font-semibold text-zinc-800 dark:text-zinc-100 leading-snug break-words">{media.title}</p>}
      {media.files.map(file => file.type === 'video'
        ? <Video key={file.urls[0]} file={file} />
        : <Picture key={file.urls[0]} file={file} onClick={onImageClick} />)}
      {media.files.length === 0 && (
        <Missing url={media.link} what={isPicture ? 'This post has no picture that can be shown here.' : 'This video cannot be played here.'} />
      )}
    </div>
  );
}
