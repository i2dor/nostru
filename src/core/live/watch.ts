import { generateSecretKey, getPublicKey, type NostrEvent } from 'nostr-tools';
import { deliver } from '../dm/socket';
import type { Live } from '../events/live';
import type { Post } from '../events/publish';
import { readReaction } from './boost';
import { readHidden, type Hidden } from './hidden';
import { listenAll } from './relays';
import { newConnection, readyCall } from './rtc';
import { isCall, pass, readAnswer, sealJoin, type Refusal } from './signals';

const LISTEN_MS = 4000;
const ASK_AGAIN_MS = 7000;
const ASKS = 4;
const KNOCK_MS = 280_000;     // what the user signed counts for five minutes
const KNOCK_AGAIN_MS = 20_000;
const COME_ON_MS = 10_000;
const GUEST_BITS = 1_500_000;  // what a guest sends to the host, a second
const CONNECT_MS = 25_000;
const AWAY_MS = 12_000;

// 'unsigned': the user, or their signer app, did not sign. 'silent': no answer. 'blocked': the two computers cannot reach each other. 'lost': it worked and then broke off.
// 'knocking': the host sees that the user wants to come in. 'unheard': they did not say yes or no.
export type Watching = 'asking' | 'knocking' | 'unheard' | 'connecting' | 'on' | 'over' | 'unsigned' | 'silent' | 'blocked' | 'lost' | Refusal;

export interface WatchOptions {
  live: Pick<Live, 'address' | 'direct' | 'relays'>;
  sign: (post: Post) => Promise<NostrEvent>;
  onStream: (stream: MediaStream) => void;
  onChange: (state: Watching, viewers?: number) => void;
  onReaction?: (emoji: string) => void;
  onScreen?: (place: Place) => void;
  onHidden?: (hidden: Hidden) => void;
}

// On the screen of a live. 'away': not on it. 'coming': the two computers agree on it.
export type Place = 'away' | 'asked' | 'invited' | 'coming' | 'on';

export interface Seat {
  (): void;
  react: (emoji: string) => void;
  raiseHand: (up: boolean) => void;
  // With a camera, a microphone or both. The caller turns them off when the place is 'away' again.
  comeOn: (tracks: { video: MediaStreamTrack | null; audio: MediaStreamTrack | null }) => Promise<void>;
  swap: (kind: 'video' | 'audio', track: MediaStreamTrack | null) => Promise<void>;
  stepDown: () => void;
}

// The side that watches. Returns a function that leaves, and one that reacts.
export function watchDirect({ live: { address, direct: room, relays }, sign, onStream, onChange, onReaction, onScreen, onHidden }: WatchOptions): Seat {
  const key = generateSecretKey();
  const pc = newConnection();
  const stream = new MediaStream();
  const timers = new Set<ReturnType<typeof setTimeout>>();
  let stopListening = () => {};
  let done = false;
  let answered = false;
  let channel: RTCDataChannel | undefined;
  let away: ReturnType<typeof setTimeout> | undefined;

  let place: Place = 'away';
  const say = (what: object) => { try { channel?.send(JSON.stringify(what)); } catch { /* not open */ } };
  const move = (next: Place) => { if (place !== next && !done) { place = next; onScreen?.(next); } };
  const send = (tracks: Partial<Record<string, MediaStreamTrack | null>>) => Promise.all(pc.getTransceivers()
    .filter(line => line.receiver.track.kind in tracks)
    .map(line => line.sender.replaceTrack(tracks[line.receiver.track.kind] ?? null)));
  const offScreen = () => { move('away'); void send({ video: null, audio: null }).catch(() => { /* it is closing */ }); };
  // The host wants something of the one who watches, or answers them
  const onStage = (said: { invite?: unknown; off?: unknown; answer?: unknown }) => {
    if (said.off === true) offScreen();
    else if (said.invite === true) { if (place === 'away' || place === 'asked') move('invited'); }
    else if (isCall(said.answer) && place === 'coming') {
      void pc.setRemoteDescription({ type: 'answer', sdp: said.answer }).then(() => {
        if (place !== 'coming') return;
        move('on');
        for (const sender of pc.getSenders()) {
          if (sender.track?.kind !== 'video') continue;
          const now = sender.getParameters();
          if (!now.encodings?.length) continue;
          now.encodings[0].maxBitrate = GUEST_BITS;
          sender.setParameters(now).catch(() => { /* Chrome chooses */ });
        }
      }).catch(() => { say({ off: true }); offScreen(); });
    }
  };

  const after = (ms: number, act: () => void) => {
    const timer = setTimeout(() => { timers.delete(timer); act(); }, ms);
    timers.add(timer);
    return timer;
  };
  const leave = () => {
    if (done) return;
    done = true;
    for (const timer of timers) clearTimeout(timer);
    stopListening();
    pc.close();
  };
  const end = (state: Watching) => {
    if (done) return;
    leave();
    onChange(state);
  };

  let viewers: number | undefined;
  let state: Watching = 'asking';
  const show = (next: Watching) => { state = next; if (!done) onChange(state, viewers); };

  pc.addEventListener('track', ({ track }) => { stream.addTrack(track); onStream(stream); });
  pc.addEventListener('connectionstatechange', () => {
    if (done) return;
    if (pc.connectionState === 'connected') {
      if (away) clearTimeout(away);
      away = undefined;
      show('on');
    } else if (pc.connectionState === 'disconnected') away ??= after(AWAY_MS, () => end('lost'));
    else if (pc.connectionState === 'failed') end(state === 'on' ? 'lost' : 'blocked');
  });

  const answer = async (event: NostrEvent) => {
    const said = readAnswer(event, key, room!);
    if (!said || answered || done) return;
    if ('no' in said) { end(said.no); return; }
    if ('wait' in said) { if (state === 'asking') show('knocking'); return; }
    answered = true;
    show('connecting');
    after(CONNECT_MS, () => { if (state !== 'on') end('blocked'); });
    await pc.setRemoteDescription({ type: 'answer', sdp: said.answer });
  };

  void (async () => {
    if (!room) { end('silent'); return; }
    onChange('asking');
    const me = getPublicKey(key);
    const signed = await sign(pass(address, room, me)).catch(() => null);
    if (!signed) { end('unsigned'); return; }
    if (done) return;
    pc.addTransceiver('video', { direction: 'recvonly' });
    pc.addTransceiver('audio', { direction: 'recvonly' });
    channel = pc.createDataChannel('nostru');
    channel.addEventListener('message', ({ data }) => {
      try {
        const said = JSON.parse(String(data)) as { viewers?: unknown; over?: unknown; react?: unknown; invite?: unknown; off?: unknown; answer?: unknown; hidden?: unknown };
        onStage(said);
        const hidden = readHidden(said.hidden);
        if (hidden && !done) onHidden?.(hidden);
        const emoji = readReaction(said.react);
        if (emoji && !done) onReaction?.(emoji);
        if (said.over === true) end('over');
        else if (typeof said.viewers === 'number') { viewers = said.viewers; show(state); }
      } catch { /* not for this version */ }
    });
    channel.addEventListener('open', () => say({ can: 'stage' }));
    channel.addEventListener('close', () => { if (state === 'on') away ??= after(3000, () => end('lost')); });
    await pc.setLocalDescription(await pc.createOffer());
    const offer = await readyCall(pc);
    if (done) return;
    // Nothing is kept by the relays, so this side listens before it asks
    await new Promise<void>(resolve => {
      after(LISTEN_MS, resolve);
      stopListening = listenAll(relays, me, key, event => { void answer(event).catch(() => end('blocked')); }, resolve);
    });
    const since = Date.now();
    const knocking = () => state === 'knocking';
    for (let i = 0; !answered && !done && (knocking() ? Date.now() - since < KNOCK_MS : i < ASKS); i++) {
      void deliver(relays, sealJoin(key, room, offer, signed), key);
      await new Promise<void>(resolve => { after(knocking() ? KNOCK_AGAIN_MS : ASK_AGAIN_MS, resolve); });
    }
    if (!answered) end(knocking() ? 'unheard' : 'silent');
  })().catch(() => end('silent'));

  return Object.assign(leave, {
    react: (emoji: string) => say({ react: emoji }),
    raiseHand: (up: boolean) => {
      if (up ? place !== 'away' : place !== 'asked' && place !== 'invited') return;
      say(up ? { hand: true } : { off: true });
      move(up ? 'asked' : 'away');
    },
    comeOn: async (tracks: { video: MediaStreamTrack | null; audio: MediaStreamTrack | null }) => {
      if (place !== 'invited') throw new Error('The invitation is over.');
      move('coming');
      try {
        await send({ ...tracks });
        for (const line of pc.getTransceivers()) line.direction = 'sendrecv';
        await pc.setLocalDescription(await pc.createOffer());
        say({ stage: pc.localDescription?.sdp });
        after(COME_ON_MS, () => { if (place === 'coming') { say({ off: true }); offScreen(); } });
      } catch (e) {
        say({ off: true });
        offScreen();
        throw e;
      }
    },
    swap: async (kind: 'video' | 'audio', track: MediaStreamTrack | null) => { if (place === 'on') await send({ [kind]: track }); },
    stepDown: () => { say({ off: true }); offScreen(); },
  });
}
