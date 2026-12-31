import { generateSecretKey, getPublicKey, type NostrEvent } from 'nostr-tools';
import { deliver } from '../dm/socket';
import type { Live } from '../events/live';
import type { Post } from '../events/publish';
import { listenAll } from './relays';
import { newConnection, readyCall } from './rtc';
import { pass, readAnswer, sealJoin, type Refusal } from './signals';

const LISTEN_MS = 4000;
const ASK_AGAIN_MS = 7000;
const ASKS = 4;
const CONNECT_MS = 25_000;
const AWAY_MS = 12_000;

// 'unsigned': the user, or their signer app, did not sign. 'silent': no answer. 'blocked': the two computers cannot reach each other. 'lost': it worked and then broke off.
export type Watching = 'asking' | 'connecting' | 'on' | 'over' | 'unsigned' | 'silent' | 'blocked' | 'lost' | Refusal;

export interface WatchOptions {
  live: Pick<Live, 'address' | 'direct' | 'relays'>;
  sign: (post: Post) => Promise<NostrEvent>;
  onStream: (stream: MediaStream) => void;
  onChange: (state: Watching, viewers?: number) => void;
}

// The side that watches. Returns a function that leaves.
export function watchDirect({ live: { address, direct: room, relays }, sign, onStream, onChange }: WatchOptions): () => void {
  const key = generateSecretKey();
  const pc = newConnection();
  const stream = new MediaStream();
  const timers = new Set<ReturnType<typeof setTimeout>>();
  let stopListening = () => {};
  let done = false;
  let answered = false;
  let away: ReturnType<typeof setTimeout> | undefined;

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
    const channel = pc.createDataChannel('nostru');
    channel.addEventListener('message', ({ data }) => {
      try {
        const said = JSON.parse(String(data)) as { viewers?: unknown; over?: unknown };
        if (said.over === true) end('over');
        else if (typeof said.viewers === 'number') { viewers = said.viewers; show(state); }
      } catch { /* not for this version */ }
    });
    channel.addEventListener('close', () => { if (state === 'on') away ??= after(3000, () => end('lost')); });
    await pc.setLocalDescription(await pc.createOffer());
    const offer = await readyCall(pc);
    if (done) return;
    // Nothing is kept by the relays, so this side listens before it asks
    await new Promise<void>(resolve => {
      after(LISTEN_MS, resolve);
      stopListening = listenAll(relays, me, key, event => { void answer(event).catch(() => end('blocked')); }, resolve);
    });
    for (let i = 0; i < ASKS && !answered && !done; i++) {
      void deliver(relays, sealJoin(key, room, offer, signed), key);
      await new Promise<void>(resolve => { after(ASK_AGAIN_MS, resolve); });
    }
    if (!answered) end('silent');
  })().catch(() => end('silent'));

  return leave;
}
