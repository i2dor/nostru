import { useContext, useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { IconPhotoOff, IconPlayerPlayFilled } from '@tabler/icons-react';
import type { NDKEvent } from '@nostr-dev-kit/ndk';
import { frameOf, heightOfRows, mediaOf, mostOf, rowsOf, wide, type MediaFile, type Placed } from '../../core/events/media';
import { clock, startOf, youtubeId } from '../../core/clip/video';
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

// As wide as the text, in every post. In a wide column the upright one stays lower than it is wide.
const FRAME = 'relative block w-full max-w-[44rem] max-h-[min(var(--tall),30rem,80vh)] overflow-hidden rounded-xl';
const SHAPES = { lying: 'aspect-video', upright: 'aspect-square' };
const EMPTY = 'bg-zinc-100 dark:bg-zinc-800';
// What fills the sides of a file that is not as wide, or not as high, as its frame: the same file, out of focus
const BEHIND = 'pointer-events-none absolute inset-0 h-full w-full scale-110 object-cover opacity-60 blur-xl';

// Several pictures together are as wide as a single one, and may be higher. Each row has its part of that height.
const rowStyle = (row: Placed[], rows: Placed[][]): CSSProperties => ({
  aspectRatio: String(wide(row)),
  maxHeight: `calc(min(var(--tall) * 1.75, 80vh) * ${(1 / wide(row) / heightOfRows(rows)).toFixed(3)})`,
});

// A picture, whole, in the place that its parent gives it. In a row the gap takes a hair of that place: there it grows by as much.
function Tile({ file, loaded, inRow, onLoad, onGone }: { file: MediaFile; loaded: boolean; inRow: boolean; onLoad: (size: Size) => void; onGone: () => void }) {
  const [tried, setTried] = useState(0);
  const url = file.urls[tried];
  return (
    <>
      {loaded && <img src={url} alt="" aria-hidden decoding="async" className={BEHIND} />}
      <img
        key={url}
        src={url}
        alt={file.alt ?? ''}
        title={file.alt}
        loading="lazy"
        decoding="async"
        style={mostOf(file)}
        className={`absolute inset-0 m-auto h-full w-full object-contain ${inRow ? 'scale-[1.015]' : ''}`}
        onLoad={e => onLoad({ width: e.currentTarget.naturalWidth, height: e.currentTarget.naturalHeight })}
        onError={() => { if (tried + 1 < file.urls.length) setTried(tried + 1); else onGone(); }}
      />
    </>
  );
}

// The pictures of a post. Each stands whole in its frame, several share rows. What the author says about the size
// is only for the time until the picture is there: it is often wrong for photos that a phone turned.
export function Pictures({ files, onOpen }: { files: MediaFile[]; onOpen?: OpenPictures }) {
  const [real, setReal] = useState<Real>({});
  const [gone, setGone] = useState<string[]>([]);
  const here = files.filter((f, i) => !gone.includes(f.urls[0]) && files.findIndex(g => g.urls[0] === f.urls[0]) === i);
  const sized = here.map(f => ({ ...f, ...real[f.urls[0]] }));
  const all = here.map(({ urls, alt }) => ({ urls, alt }));

  const tile = (i: number) => {
    const name = here[i].urls[0];
    return (
      <Tile key={name} file={sized[i]} loaded={name in real} inRow={here.length > 1}
        onLoad={size => { if (size.width && size.height) setReal(before => ({ ...before, [name]: size })); }}
        onGone={() => setGone(before => [...before, name])} />
    );
  };
  // Opens the picture; without onOpen it is only to look at
  const frame = (i: number, className: string, style: CSSProperties | undefined, inside: ReactNode) => (onOpen
    ? <button key={here[i].urls[0]} type="button" onClick={e => { e.stopPropagation(); onOpen(all, i); }} style={style} aria-label={here[i].alt ? undefined : 'Show the picture larger'} className={`${className} cursor-zoom-in`}>{inside}</button>
    : <div key={here[i].urls[0]} style={style} className={className}>{inside}</div>);

  const more = here.length - MOST;
  const rows = rowsOf(sized.slice(0, MOST));
  return (
    <>
      {here.length === 1 ? (
        frame(0, `${FRAME} ${SHAPES[frameOf(sized[0])]} ${EMPTY}`, undefined, tile(0))
      ) : here.length > 1 && (
        <div className="w-full max-w-[44rem] space-y-1 overflow-hidden rounded-xl">
          {rows.map(row => (
            <div key={row[0].at} className="flex w-full gap-1" style={rowStyle(row, rows)}>
              {row.map(({ at, ratio }) => frame(at, `relative min-w-0 overflow-hidden ${EMPTY}`, { flex: `${ratio} 1 0` }, (
                <>
                  {tile(at)}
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
  const [still, setStill] = useState<Size | null>(null); // the size of its poster, so that the frame does not change on play
  const behind = useRef<HTMLCanvasElement>(null);
  const drawn = useRef(false); // once the video has begun to play: its first picture is often black

  // The picture that is on, small, for the sides of the frame
  const draw = () => {
    const [video, canvas] = [ref.current, behind.current];
    if (!video?.videoWidth || !canvas) return;
    canvas.height = Math.max(1, Math.round((canvas.width * video.videoHeight) / video.videoWidth));
    canvas.getContext('2d')?.drawImage(video, 0, 0, canvas.width, canvas.height);
  };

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
    <div className={`${FRAME} ${SHAPES[frameOf(real ?? still ?? file)]} bg-black`} onClick={e => e.stopPropagation()}>
      {file.poster && !real && <img src={file.poster} alt="" aria-hidden loading="lazy" decoding="async" className={BEHIND}
        onLoad={e => { const { naturalWidth: width, naturalHeight: height } = e.currentTarget; if (width && height) setStill({ width, height }); }} />}
      <canvas ref={behind} width={48} height={27} aria-hidden className={`${BEHIND} ${real ? '' : 'hidden'}`} />
      <video
        ref={ref}
        controls
        playsInline
        poster={file.poster}
        preload={file.poster || !near ? 'none' : 'metadata'}
        aria-label={file.alt}
        className="absolute inset-0 h-full w-full object-contain"
        onLoadedMetadata={e => { const { videoWidth: width, videoHeight: height } = e.currentTarget; if (width && height) setReal({ width, height }); }}
        onLoadedData={draw}
        onSeeked={draw}
        onTimeUpdate={e => { if (!drawn.current && e.currentTarget.currentTime > 1) { drawn.current = true; draw(); } }}
      >
        {file.urls.map((url, i) => (
          // Chrome goes to the next address when one fails. After the last one there is nothing left to try.
          <source key={url} src={url} onError={i === file.urls.length - 1 ? () => setFailed(true) : undefined} />
        ))}
      </video>
    </div>
  );
}

// The picture of a YouTube video, in the same frame. The video itself plays on YouTube.
const STILLS = ['hq720', 'mqdefault']; // the large one is not there for every video
const NO_PICTURE = 120; // YouTube answers with a gray one this wide when it has none

export function YouTubeCard({ url }: { url: string }) {
  const start = startOf(url);
  const [tried, setTried] = useState(0);
  if (tried >= STILLS.length) return null;
  const still = `https://i.ytimg.com/vi/${youtubeId(url)}/${STILLS[tried]}.jpg`;
  const next = () => setTried(tried + 1);
  const picture = (className: string, main: boolean) => (
    <img src={still} alt="" aria-hidden={!main} loading="lazy" decoding="async" referrerPolicy="no-referrer" className={className}
      onError={main ? next : undefined} onLoad={main ? e => { if (e.currentTarget.naturalWidth <= NO_PICTURE) next(); } : undefined} />
  );
  return (
    <a href={url} target="_blank" rel="noopener noreferrer" aria-label="Watch on YouTube" title="Watch on YouTube"
      onClick={e => e.stopPropagation()} className={`${FRAME} ${SHAPES.lying} ${EMPTY}`}>
      {picture(BEHIND, false)}
      {picture('absolute inset-0 h-full w-full object-contain', true)}
      <span className="absolute inset-0 flex items-center justify-center">
        <span className="flex items-center justify-center w-12 h-12 rounded-full bg-black/70 text-white"><IconPlayerPlayFilled size={22} /></span>
      </span>
      {start > 0 && <span className="absolute bottom-2 right-2 px-1.5 py-0.5 rounded bg-black/80 text-white text-xs tabular-nums">from {clock(start)}</span>}
    </a>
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
