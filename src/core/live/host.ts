import { getPublicKey, type NostrEvent } from 'nostr-tools';
import { deliver } from '../dm/socket';
import { listenAll } from './relays';
import { readReaction } from './boost';
import { NOTHING_HIDDEN, type Hidden } from './hidden';
import { newConnection, readyCall, videoBits } from './rtc';
import { isCall, isOneCall, readJoin, sealSignal, type Answer, type Join, type Refusal } from './signals';

export const MOST_VIEWERS = 8;
const CONNECT_MS = 40_000;
const AWAY_MS = 15_000;       // a short break of the network is not the end
const REFUSALS = 20;          // a minute
export const MOST_KNOCKS = 10;
const GONE_MS = 50_000;       // whoever waits at the door says so more often than that
const REACT_MS = 150;         // between two reactions of one viewer
const TOLD = 3;               // times that one who waits is told so

export const MOST_GUESTS = 5;    // on the screen, next to the host
const MOST_SAID = 60;          // messages of one viewer in a minute, reactions aside

export interface Viewer {
  pubkey: string;
  watching: boolean;
  can?: true;       // their Nostru knows how to come on the screen
  hand?: true;      // they ask to
  invited?: true;
  guest?: true;     // they are on it
}

export interface GuestTracks { video: MediaStreamTrack | null; audio: MediaStreamTrack | null }

interface Peer { reply: string; pc: RTCPeerConnection; channel?: RTCDataChannel; answer?: Answer; watching: boolean; can?: boolean; hand?: boolean; invited?: boolean; guest?: boolean; said?: { since: number; count: number }; reacted?: number; timer?: ReturnType<typeof setTimeout> }

export interface HostOptions {
  address: string;
  relays: string[];
  key: Uint8Array;                                 // of this live, not of the account
  mayWatch: (pubkey: string) => Promise<boolean | 'ask'>;
  track: (kind: string, who: string) => MediaStreamTrack | null;
  onGuest?: (pubkey: string, tracks: GuestTracks | null) => void; // null: they are off the screen
  onViewers: (viewers: Viewer[]) => void;
  onReaction?: (emoji: string) => void;
  onKnocks?: (pubkeys: string[]) => void;          // who asks to come in
}

// The side that is live: one connection for each viewer, straight from this computer to theirs
export class LiveHost {
  private peers = new Map<string, Peer>();
  private sentAway = new Set<string>();
  private refused: number[] = [];
  private knocks = new Map<string, { join: Join; told: number; timer: ReturnType<typeof setTimeout> }>();
  private letInByHand = new Set<string>();
  private declined = new Set<string>();
  private doorOpen = true;
  private hidden = NOTHING_HIDDEN;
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
    const { who } = join;
    if (this.declined.has(who)) { this.refuse(join, 'declined'); return; }
    const may = !this.sentAway.has(who) && await this.options.mayWatch(who);
    if (this.over) return;
    if (!may) { this.refuse(join, 'circle'); return; }
    if (may === true || this.letInByHand.has(who)) await this.admit(join);
    else this.knock(join);
  }

  // Not one of the circle: nothing about this computer is told until the host lets them in
  private knock(join: Join): void {
    const { who, reply } = join;
    if (!this.doorOpen) { this.refuse(join, 'circle'); return; }
    const before = this.knocks.get(who);
    if (!before && this.knocks.size >= MOST_KNOCKS) { this.refuse(join, 'full'); return; }
    clearTimeout(before?.timer);
    const told = before?.join.reply === reply ? before.told : 0;
    this.knocks.set(who, { join, told: told + 1, timer: setTimeout(() => { this.knocks.delete(who); this.knocked(); }, GONE_MS) });
    if (told < TOLD) this.send(reply, { wait: true });
    if (!before) this.knocked();
  }

  private knocked(): void {
    if (!this.over) this.options.onKnocks?.(Array.from(this.knocks.keys()));
  }

  private fromDoor(who: string): Join | null {
    const knock = this.knocks.get(who);
    if (!knock) return null;
    clearTimeout(knock.timer);
    this.knocks.delete(who);
    this.knocked();
    return knock.join;
  }

  async letIn(who: string): Promise<void> {
    const join = this.fromDoor(who);
    if (!join) return;
    this.letInByHand.add(who); // also when they come back
    await this.admit(join);
  }

  decline(who: string): void {
    const join = this.fromDoor(who);
    if (!join) return;
    this.declined.add(who);
    this.send(join.reply, { no: 'declined' });
  }

  // Nobody else may ask
  closeDoor(): void {
    this.doorOpen = false;
    for (const who of Array.from(this.knocks.keys())) {
      const join = this.fromDoor(who);
      if (join) this.send(join.reply, { no: 'circle' });
    }
  }

  private async admit(join: Join): Promise<void> {
    const { who, reply } = join;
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
      channel.addEventListener('message', ({ data }) => {
        if (this.peers.get(who) !== peer) return;
        try { this.heard(who, peer, JSON.parse(String(data))); } catch { /* not for this version */ }
      });
      const greet = () => { this.tell(peer); if (this.hidden !== NOTHING_HIDDEN) this.say(peer, { hidden: this.hidden }); };
      channel.addEventListener('open', greet);
      greet();
    });
    try {
      if (!isOneCall(join.offer)) throw new Error('More lines than one picture and one sound.');
      await pc.setRemoteDescription({ type: 'offer', sdp: join.offer });
      for (const line of pc.getTransceivers()) {
        const { kind } = line.receiver.track;
        line.direction = 'sendonly';
        await line.sender.replaceTrack(this.options.track(kind, who));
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
    await Promise.all(Array.from(this.peers).flatMap(([who, { pc }]) => pc.getTransceivers()
      .filter(line => line.receiver.track.kind === kind)
      .map(line => line.sender.replaceTrack(this.options.track(kind, who)).catch(() => { /* it is closing */ }))));
  }

  // From the chat, for everyone in the live, also those who come later
  hide(hidden: Hidden): void {
    this.hidden = hidden;
    for (const peer of this.peers.values()) this.say(peer, { hidden });
  }

  private say(peer: Peer, what: object): void {
    try { peer.channel?.send(JSON.stringify(what)); } catch { /* not open */ }
  }

  private heard(who: string, peer: Peer, what: unknown): void {
    if (typeof what !== 'object' || what === null) return;
    const now = Date.now();
    const said = what as { react?: unknown; can?: unknown; hand?: unknown; stage?: unknown; off?: unknown };
    if ('react' in said) {
      const emoji = readReaction(said.react);
      if (!emoji || now - (peer.reacted ?? 0) < REACT_MS) return;
      peer.reacted = now;
      this.react(emoji, peer);
      this.options.onReaction?.(emoji);
      return;
    }
    if (!peer.said || now - peer.said.since > 60_000) peer.said = { since: now, count: 0 };
    if (++peer.said.count > MOST_SAID) return;
    if (said.can === 'stage') peer.can = true;
    else if (typeof said.hand === 'boolean') peer.hand = said.hand && !peer.guest;
    else if (said.stage !== undefined) { void this.comeOn(who, peer, said.stage).catch(() => { this.offStage(who); }); return; }
    else if (said.off === true) this.stepDown(who, peer);
    else return;
    this.changed();
  }

  private guests = () => Array.from(this.peers.values()).filter(p => p.guest).length;

  // They see it and turn on their camera themselves
  invite(who: string): void {
    const peer = this.peers.get(who);
    if (!peer?.can || peer.guest || this.guests() >= MOST_GUESTS) return;
    peer.invited = true;
    peer.hand = false;
    this.say(peer, { invite: true });
    this.changed();
  }

  // Also for a hand that is up, or an invitation
  offStage(who: string): void {
    const peer = this.peers.get(who);
    if (!peer) return;
    this.say(peer, { off: true });
    this.stepDown(who, peer);
    this.changed();
  }

  private stepDown(who: string, peer: Peer): void {
    const was = peer.guest;
    peer.hand = peer.invited = peer.guest = false;
    if (was) this.options.onGuest?.(who, null);
  }

  // Over the connection that is there: no relay is asked, and nobody signs anything
  private async comeOn(who: string, peer: Peer, call: unknown): Promise<void> {
    if (!isCall(call) || !isOneCall(call) || !(peer.invited || peer.guest) || (!peer.guest && this.guests() >= MOST_GUESTS)) { this.offStage(who); return; }
    const { pc } = peer;
    await pc.setRemoteDescription({ type: 'offer', sdp: call });
    const lines = pc.getTransceivers();
    for (const line of lines) line.direction = 'sendrecv';
    await pc.setLocalDescription(await pc.createAnswer());
    if (this.peers.get(who) !== peer || !(peer.invited || peer.guest)) return; // sent off meanwhile
    this.say(peer, { answer: pc.localDescription?.sdp });
    peer.invited = false;
    peer.guest = true;
    const from = (kind: string) => lines.find(line => line.receiver.track.kind === kind)?.receiver.track ?? null;
    this.options.onGuest?.(who, { video: from('video'), audio: from('audio') });
    this.changed();
  }

  // To everyone but the one it came from
  react(emoji: string, from?: object): void {
    for (const peer of this.peers.values()) {
      if (peer === from) continue;
      try { peer.channel?.send(JSON.stringify({ react: emoji })); } catch { /* not open */ }
    }
  }

  sendAway(who: string): void {
    this.sentAway.add(who);
    const peer = this.peers.get(who);
    if (peer) this.drop(who, peer);
  }

  viewers(): Viewer[] {
    return Array.from(this.peers, ([pubkey, { watching, can, hand, invited, guest }]) => ({
      pubkey, watching, ...(can && { can }), ...(hand && { hand }), ...(invited && { invited }), ...(guest && { guest }),
    }));
  }

  close(): void {
    this.over = true;
    this.stopListening();
    for (const { join, timer } of this.knocks.values()) {
      clearTimeout(timer);
      this.send(join.reply, { no: 'over' });
    }
    this.knocks.clear();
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
    this.stepDown(who, peer);
    peer.pc.close();
    this.changed();
  }
}
