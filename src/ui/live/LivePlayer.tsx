import { useState, type ReactNode } from 'react';
import { IconPlayerPlayFilled } from '@tabler/icons-react';
import { liveLink, type Live } from '../../core/events/live';
import { youtubeId } from '../../core/clip/video';

const HLS = 'application/vnd.apple.mpegurl';
const IS_HLS = /\.m3u8(?:[?#]|$)/i;

const playsHls = () => document.createElement('video').canPlayType(HLS) !== '';

// Never so tall, in a wide and low panel, that the chat has no place under it
export const SCREEN = 'relative aspect-video max-h-[38vh] w-full shrink-0 overflow-hidden bg-black';

export const heightOf = (share: number | null) => (share === null ? undefined : { height: `${share * 100}%`, maxHeight: 'none' });

export function Line({ children }: { children: ReactNode }) {
  return <p className="space-x-3 px-4 py-6 text-center text-xs leading-relaxed text-zinc-400">{children}</p>;
}

// Nothing is asked from the server of the video until the user presses play: it sees who watches.
// onPlay: the user is now part of the live
// share: how much of the height it takes, when the user chose it
export function LivePlayer({ live, onPlay, share, screenRef }: { live: Live; onPlay: () => void; share: number | null; screenRef: (screen: HTMLDivElement | null) => void }) {
  const [url, setUrl] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const [noPicture, setNoPicture] = useState(false);
  const video = live.status === 'live' ? live.stream : live.status === 'ended' ? live.recording : undefined;

  const size = heightOf(share);
  const elsewhere = <a href={liveLink(live)} target="_blank" rel="noopener noreferrer" className="text-accent hover:underline">Open it on zap.stream</a>;
  const picture = live.picture && !noPicture && (
    // All of it, whatever the height that the user gave it; its own colors fill the sides
    <>
      <img src={live.picture} alt="" aria-hidden className="absolute inset-0 h-full w-full scale-110 object-cover opacity-50 blur-xl" />
      <img src={live.picture} alt="" onError={() => setNoPicture(true)} className="absolute inset-0 h-full w-full object-contain" />
    </>
  );

  if (!url && !video) {
    if (picture) return <div ref={screenRef} className={SCREEN} style={size}>{picture}</div>;
    return live.status === 'ended' ? <Line>This live has ended and has no recording.</Line> : null;
  }
  const source = url ?? video!;
  if (youtubeId(source)) {
    return <Line><a href={source} target="_blank" rel="noopener noreferrer" className="text-accent hover:underline">Watch it on YouTube</a></Line>;
  }
  if (IS_HLS.test(source) && !playsHls()) {
    return <Line><span>This version of Chrome cannot play live video. Update Chrome, or watch it in a tab.</span>{elsewhere}</Line>;
  }
  if (failed) {
    return (
      <Line>
        <span>The video does not play. It may have ended, or its server does not answer.</span>
        <button type="button" onClick={() => { setFailed(false); setUrl(video ?? source); }} className="text-accent hover:underline">Try again</button>
        {elsewhere}
      </Line>
    );
  }
  return (
    <div ref={screenRef} className={SCREEN} style={size}>
      {url ? (
        <video
          key={url}
          src={url}
          controls
          autoPlay
          playsInline
          aria-label={live.title}
          onError={() => setFailed(true)}
          className="h-full w-full"
        />
      ) : (
        <>
          {picture}
          <button
            type="button"
            onClick={() => { setUrl(source); onPlay(); }}
            className="absolute inset-0 flex items-center justify-center bg-black/30 text-white transition-colors hover:bg-black/40"
          >
            <span className="flex items-center gap-2 rounded-full bg-black/70 px-4 py-2 text-sm font-medium">
              <IconPlayerPlayFilled size={16} /> {live.status === 'live' ? 'Watch' : 'Watch the recording'}
            </span>
          </button>
        </>
      )}
    </div>
  );
}
