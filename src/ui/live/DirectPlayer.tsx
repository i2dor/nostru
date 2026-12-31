import { useEffect, useRef, useState } from 'react';
import { IconPlayerPlayFilled } from '@tabler/icons-react';
import type { NostrEvent } from 'nostr-tools';
import { useNDK } from '../../core/ndk';
import type { Live } from '../../core/events/live';
import { signPost } from '../../core/events/publish';
import { watchDirect, type Place, type Seat, type Watching } from '../../core/live/watch';
import { openInTab } from '../../core/openPages';
import { useRemoteSession } from '../context/AccountContext';
import { useFollows } from '../feed/hooks';
import { heightOf, Line, SCREEN } from './LivePlayer';
import { setHidden } from './moderation';
import { useName } from './names';
import { floatReaction, FloatingReactions, forgetReactions, ReactionBar } from './Reactions';
import { OnTheScreen } from './OnTheScreen';
import { OwnScreen } from './OwnScreen';
import { useStudio } from './studio';

interface Props { live: Live; me: string; onPlay: () => void; share: number | null; screenRef: (screen: HTMLDivElement | null) => void }

const NOT_WORKING: Partial<Record<Watching, (name: string) => string>> = {
  over: name => `${name} ended the live.`,
  unsigned: () => 'To let you in, your account has to sign, and it did not.',
  silent: name => `${name}'s computer does not answer. The live may be over.`,
  blocked: name => `Your computer cannot reach ${name}'s. One of the two networks does not allow it; another network, such as a phone's, may.`,
  lost: name => `The connection to ${name} broke off.`,
  circle: name => `Only people that ${name} follows can watch.`,
  declined: name => `${name} did not let you in.`,
  unheard: name => `${name} did not answer. They may not have seen that you ask.`,
  full: () => 'All the places are taken. Try again later.',
};

function Watch({ live, me, onPlay, share, screenRef }: Props) {
  const { ndk } = useNDK();
  const phone = useRemoteSession() !== null; // the key is there
  const [signing, setSigning] = useState(false);
  const name = useName(live.host);
  const { list, uncertain } = useFollows(live.host);
  const [asked, setAsked] = useState(0);
  const [state, setState] = useState<Watching | null>(null);
  const [viewers, setViewers] = useState<number>();
  const [stream, setStream] = useState<MediaStream | null>(null);
  const video = useRef<HTMLVideoElement>(null);
  const seat = useRef<Seat | null>(null);
  const [place, setPlace] = useState<Place>('away');
  const { address, direct } = live;

  useEffect(() => {
    if (!asked || !ndk) return;
    setStream(null);
    forgetReactions();
    setViewers(undefined);
    const mine = watchDirect({
      live,
      sign: async post => {
        setSigning(true);
        try { return (await signPost(ndk, post)).rawEvent() as NostrEvent; } finally { setSigning(false); }
      },
      onStream: setStream,
      onChange: (next, count) => { setState(next); setViewers(count); },
      onReaction: floatReaction,
      onScreen: setPlace,
      onHidden: hidden => setHidden(address, hidden),
    });
    seat.current = mine;
    return () => { mine(); seat.current = null; setPlace('away'); };
  // A newer version of the same live is no reason to connect again
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [asked, ndk, address, direct]);

  const on = state === 'on' || state === 'connecting' || state === 'asking' || state === 'knocking';
  useEffect(() => { if (video.current && video.current.srcObject !== stream) video.current.srcObject = stream; }, [stream, on]);

  if (!me) return <Line>Open your account to watch.</Line>;
  // Asked before anything is sent, since the question itself tells the host the viewer's internet address
  const outside = !!list && list.length > 0 && !list.includes(me);
  if (!state && outside && !live.asks) return <Line>{NOT_WORKING.circle!(name)}</Line>;
  if (state && !on) {
    return (
      <Line>
        <span>{NOT_WORKING[state]!(name)}</span>
        {state !== 'circle' && state !== 'declined' && <button type="button" onClick={() => { setState('asking'); setAsked(n => n + 1); }} className="text-accent hover:underline">Try again</button>}
      </Line>
    );
  }
  return (
    <>
    <div ref={screenRef} className={SCREEN} style={heightOf(share)}>
      {state ? (
        <>
          <video ref={video} controls={state === 'on'} autoPlay playsInline aria-label={live.title} className="h-full w-full" />
          {state !== 'on' && (
            <p role="status" className="absolute inset-0 flex items-center justify-center gap-2 text-sm text-white">
              <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/30 border-t-white" />
              {state === 'knocking' ? `Waiting for ${name} to let you in...` : state === 'connecting' ? 'Connecting...' : signing && phone ? 'Approve it on your phone...' : `Asking ${name}...`}
            </p>
          )}
          <FloatingReactions />
          {state === 'on' && viewers !== undefined && <span className="absolute left-2 top-2 rounded bg-black/60 px-1.5 py-0.5 text-[11px] text-white">{viewers} watching</span>}
        </>
      ) : (
        <div className="flex h-full flex-col items-center justify-center gap-2 px-4 text-center text-white">
          <button type="button" disabled={!ndk || (list === null && !uncertain)} onClick={() => { setState('asking'); setAsked(n => n + 1); onPlay(); }}
            className="flex items-center gap-2 rounded-full bg-white/15 px-4 py-2 text-sm font-medium transition-colors hover:bg-white/25 disabled:opacity-50">
            <IconPlayerPlayFilled size={16} /> {outside ? 'Ask to come in' : 'Watch'}
          </button>
          <p className="max-w-sm text-[11px] leading-snug text-zinc-300">
            {outside
              ? <>{name} sees who you are and your internet address when you ask, and lets you in or not. The video then comes straight from their computer, and you see their address too.</>
              : <>The video comes straight from the computer of {name}. The two of you then see each other&apos;s internet address, and {name} sees that you watch.</>}
          </p>
        </div>
      )}
    </div>
    {state === 'on' && (
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 px-3 pt-2">
        <ReactionBar onSend={emoji => seat.current?.react(emoji)} />
        <OnTheScreen place={place} seat={seat} host={name} />
      </div>
    )}
    </>
  );
}

// A live without a server in between
export function DirectPlayer(props: Props) {
  const { onAir } = useStudio();
  if (props.live.host !== props.me) return <Watch {...props} />;
  if (onAir?.address === props.live.address) return <OwnScreen share={props.share} screenRef={props.screenRef} />;
  return (
    <Line>
      <span>This is your live. It goes on in the tab where you started it.</span>
      <button type="button" onClick={() => void openInTab()} className="text-accent hover:underline">Go to the tab</button>
    </Line>
  );
}
