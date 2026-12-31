import { getPublicKey, type NostrEvent } from 'nostr-tools';
import { deliver } from '../dm/socket';
import { listenAll } from './relays';
import { newConnection, readyCall, videoBits } from './rtc';
import { readJoin, sealSignal, type Answer, type Join, type Refusal } from './signals';

export const MOST_VIEWERS = 8;
const CONNECT_MS = 40_000;
const AWAY_MS = 15_000;       // a short break of the network is not the end
const REFUSALS = 20;          // a minute

export interface Viewer { pubkey: string; watching: boolean }

interface Peer { reply: string; pc: RTCPeerConnection; channel?: RTCDataChannel; answer?: Answer; watching: boolean; timer?: ReturnType<typeof setTimeout> }

export interface HostOptions {
  address: string;
  relays: string[];
  key: Uint8Array;                                 // of this live, not of the account
  mayWatch: (pubkey: string) => Promise<boolean>;
  track: (kind: string) => MediaStreamTrack | null;
  onViewers: (viewers: Viewer[]) => void;
}

// The side that is live: one connection for each viewer, straight from this computer to theirs
export class LiveHost {
  private peers = new Map<string, Peer>();
  private sentAway = new Set<string>();
  private refused: number[] = [];
  private stopListening: () => void;
  private over = false;

  constructor(private options: HostOptions) {
    const { relays, key } = options;
    this.stopListening = listenAll(relays, getPublicKey(key), key, event => { void this.asked(event).catch(() => { /* the viewer asks again */ }); });
  }

  private send(to: string, answer: Answer): void {
    void deliver(this.options.relays, sealSignal(this.options.key, to, answer), this.options.key);
  }

  private refuse(join: Join, no: Refusal): void {
    const minute = Date.now() - 60_000;
    this.refused = this.refused.filter(at => at > minute);
    if (this.refused.length >= REFUSALS) return;
    this.refused.push(Date.now());
    this.send(join.reply, { no });
  }

  async asked(event: NostrEvent): Promise<void> {
    const join = readJoin(event, this.options.key, this.options.address);
    if (!join) return;
    const { who, reply } = join;
    if (this.sentAway.has(who) || !await this.options.mayWatch(who)) { this.refuse(join, 'circle'); return; }
    if (this.over) return;
    const before = this.peers.get(who);
    if (before?.reply === reply) { // the answer did not arrive, or is on its way
      if (before.answer) this.send(reply, before.answer);
      return;
    }
    if (!before && this.peers.size >= MOST_VIEWERS) { this.refuse(join, 'full'); return; }
    if (before) this.drop(who, before);

    const pc = newConnection();
    const peer: Peer = { reply, pc, watching: false };
    this.peers.set(who, peer);
    const leave = () => this.drop(who, peer);
    const wait = (ms: number) => { clearTimeout(peer.timer); peer.timer = setTimeout(leave, ms); };
    wait(CONNECT_MS);
    pc.addEventListener('connectionstatechange', () => {
      if (pc.connectionState === 'connected') {
        clearTimeout(peer.timer);
        peer.watching = true;
        this.changed();
      } else if (pc.connectionState === 'disconnected') wait(AWAY_MS);
      else if (pc.connectionState === 'failed' || pc.connectionState === 'closed') leave();
    });
    pc.addEventListener('datachannel', ({ channel }) => {
      peer.channel = channel;
      channel.addEventListener('close', leave);
      channel.addEventListener('open', () => this.tell(peer));
      this.tell(peer);
    });
    try {
      await pc.setRemoteDescription({ type: 'offer', sdp: join.offer });
      for (const line of pc.getTransceivers()) {
        const { kind } = line.receiver.track;
        line.direction = 'sendonly';
        await line.sender.replaceTrack(this.options.track(kind));
      }
      await pc.setLocalDescription(await pc.createAnswer());
      const answer = { answer: await readyCall(pc) };
      if (this.peers.get(who) !== peer) return;
      peer.answer = answer;
      this.send(reply, answer);
      this.changed();
    } catch (e) {
      leave();
      throw e;
    }
  }

  // Another camera, the screen, or nothing
  async retrack(kind: 'video' | 'audio'): Promise<void> {
    const track = this.options.track(kind);
    await Promise.all(Array.from(this.peers.values()).flatMap(({ pc }) => pc.getTransceivers()
      .filter(line => line.receiver.track.kind === kind)
      .map(line => line.sender.replaceTrack(track).catch(() => { /* it is closing */ }))));
  }

  sendAway(who: string): void {
    this.sentAway.add(who);
    const peer = this.peers.get(who);
    if (peer) this.drop(who, peer);
  }

  viewers(): Viewer[] {
    return Array.from(this.peers, ([pubkey, { watching }]) => ({ pubkey, watching }));
  }

  close(): void {
    this.over = true;
    this.stopListening();
    for (const { pc, channel, timer } of this.peers.values()) {
      clearTimeout(timer);
      try { channel?.send(JSON.stringify({ over: true })); } catch { /* not open */ }
      setTimeout(() => pc.close(), 500); // the last word has to get out
    }
    this.peers.clear();
  }

  private watching = () => Array.from(this.peers.values()).filter(p => p.watching).length;

  private tell(peer: Peer): void {
    try { peer.channel?.send(JSON.stringify({ viewers: this.watching() })); } catch { /* not open yet */ }
  }

  private changed(): void {
    if (this.over) return;
    const bits = videoBits(this.watching());
    for (const peer of this.peers.values()) {
      this.tell(peer);
      for (const sender of peer.pc.getSenders()) {
        if (sender.track?.kind !== 'video') continue;
        const now = sender.getParameters();
        if (!now.encodings?.length || now.encodings[0].maxBitrate === bits) continue;
        now.encodings[0].maxBitrate = bits;
        sender.setParameters(now).catch(() => { /* Chrome chooses */ });
      }
    }
    this.options.onViewers(this.viewers());
  }

  private drop(who: string, peer: Peer): void {
    clearTimeout(peer.timer);
    if (this.peers.get(who) !== peer) return;
    this.peers.delete(who);
    peer.pc.close();
    this.changed();
  }
}
