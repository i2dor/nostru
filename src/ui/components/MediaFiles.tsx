import { useContext, useEffect, useRef, useState } from 'react';
import { IconPhotoOff } from '@tabler/icons-react';
import type { NDKEvent } from '@nostr-dev-kit/ndk';
import { heightOfRows, mediaOf, rowsOf, shape, wide, type MediaFile, type Placed } from '../../core/events/media';
import type { Size } from '../../core/media/zoom';
import { NearContext } from '../feed/near';
import type { OpenPictures } from './Lightbox';

const MOST = 6; // pictures of one post at once, the others are a click away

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

type Real = Record<string, Size>;

// All rows end at the same edge, and all together are at most half as high again as one picture may be
const widthOf = (rows: Placed[][]) => `min(100%, 44rem, max(20rem, calc(min(var(--tall) * 1.5, 80vh) / ${heightOfRows(rows).toFixed(3)})))`;

// A picture in the place that its parent gives it
function Tile({ file, loaded, onLoad, onGone, className }: { file: MediaFile; loaded: boolean; onLoad: (size: Size) => void; onGone: () => void; className: string }) {
  const [tried, setTried] = useState(0);
  const url = file.urls[tried];
  return (
    <img
      key={url}
      src={url}
      alt={file.alt ?? ''}
      title={file.alt}
      loading="lazy"
      decoding="async"
      className={`${className} ${loaded ? '' : 'bg-zinc-100 dark:bg-zinc-800'}`}
      onLoad={e => onLoad({ width: e.currentTarget.naturalWidth, height: e.currentTarget.naturalHeight })}
      onError={() => { if (tried + 1 < file.urls.length) setTried(tried + 1); else onGone(); }}
    />
  );
}

// The pictures of a post. One stands in its own proportions, several share rows. What the author says about the size
// is only for the time until the picture is there: it is often wrong for photos that a phone turned.
export function Pictures({ files, onOpen }: { files: MediaFile[]; onOpen?: OpenPictures }) {
  const [real, setReal] = useState<Real>({});
  const [gone, setGone] = useState<string[]>([]);
  const here = files.filter((f, i) => !gone.includes(f.urls[0]) && files.findIndex(g => g.urls[0] === f.urls[0]) === i);
  const sized = here.map(f => ({ ...f, ...real[f.urls[0]] }));
  const all = here.map(({ urls, alt }) => ({ urls, alt }));

  const tile = (i: number, className: string) => {
    const name = here[i].urls[0];
    return (
      <Tile key={name} file={here[i]} loaded={name in real} className={className}
        onLoad={size => { if (size.width && size.height) setReal(before => ({ ...before, [name]: size })); }}
        onGone={() => setGone(before => [...before, name])} />
    );
  };
  // Opens the picture; without onOpen it is only to look at
  const frame = (i: number, className: string, style: React.CSSProperties | undefined, inside: React.ReactNode) => (onOpen
    ? <button key={here[i].urls[0]} type="button" onClick={e => { e.stopPropagation(); onOpen(all, i); }} style={style} aria-label={here[i].alt ? undefined : 'Show the picture larger'} className={`${className} cursor-zoom-in`}>{inside}</button>
    : <div key={here[i].urls[0]} style={style} className={className}>{inside}</div>);

  const more = here.length - MOST;
  const rows = rowsOf(sized.slice(0, MOST));
  return (
    <>
      {here.length === 1 ? (() => {
        const place = shape(sized[0]);
        return frame(0, 'relative block max-w-full overflow-hidden rounded-xl', place, tile(0, place ? 'absolute inset-0 h-full w-full object-cover' : 'max-h-[var(--tall)] max-w-full'));
      })() : here.length > 1 && (
        <div className="space-y-1 overflow-hidden rounded-xl" style={{ width: widthOf(rows) }}>
          {rows.map(row => (
            <div key={row[0].at} className="flex gap-1" style={{ aspectRatio: String(wide(row)) }}>
              {row.map(({ at, ratio }) => frame(at, 'relative min-w-0 overflow-hidden', { flex: `${ratio} 1 0` }, (
                <>
                  {tile(at, 'absolute inset-0 h-full w-full object-cover')}
                  {more > 0 && at === MOST - 1 && <span className="absolute inset-0 flex items-center justify-center bg-black/55 text-xl font-medium text-white">+{more}</span>}
                </>
              )))}
            </div>
          ))}
        </div>
      )}
      {gone.map(url => <Missing key={url} url={url} what="This picture is no longer on its server." />)}
    </>
  );
}

export function Video({ file }: { file: MediaFile }) {
  const ref = useRef<HTMLVideoElement>(null);
  const near = useContext(NearContext); // the start of a video is large
  const [failed, setFailed] = useState(false);
  const [real, setReal] = useState<Size | null>(null);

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
      preload={file.poster || !near ? 'none' : 'metadata'}
      aria-label={file.alt}
      style={shape(real ?? file)}
      className="rounded-xl max-h-[var(--tall)] max-w-full bg-black"
      onLoadedMetadata={e => { const { videoWidth: width, videoHeight: height } = e.currentTarget; if (width && height) setReal({ width, height }); }}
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
export function MediaFiles({ event, onImageClick }: { event: NDKEvent; onImageClick?: OpenPictures }) {
  const media = mediaOf(event);
  if (!media) return null;
  const isPicture = event.kind === 20;
  return (
    <div className="space-y-2 pb-1">
      {media.title && <p className="text-sm font-semibold text-zinc-800 dark:text-zinc-100 leading-snug break-words">{media.title}</p>}
      {media.files.filter(file => file.type === 'video').map(file => <Video key={file.urls[0]} file={file} />)}
      <Pictures files={media.files.filter(file => file.type === 'image')} onOpen={onImageClick} />
      {media.files.length === 0 && (
        <Missing url={media.link} what={isPicture ? 'This post has no picture that can be shown here.' : 'This video cannot be played here.'} />
      )}
    </div>
  );
}
