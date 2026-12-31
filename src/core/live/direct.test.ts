import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { finalizeEvent, generateSecretKey, getPublicKey, type NostrEvent } from 'nostr-tools';

// One relay that hands everything on at once, and connections that work when both sides know each other's call
const { listeners, sent } = vi.hoisted(() => ({
  listeners: new Set<{ to: string; hear: (event: NostrEvent) => void }>(),
  sent: [] as NostrEvent[],
}));
vi.mock('../dm/socket', () => ({
  listen: vi.fn((_url: string, filter: { '#p': string[] }, _key: unknown, on: { onEvent: (event: NostrEvent) => void; onStored?: () => void }) => {
    const one = { to: filter['#p'][0], hear: on.onEvent };
    listeners.add(one);
    on.onStored?.();
    return () => { listeners.delete(one); };
  }),
  deliver: vi.fn(async (_urls: string[], event: NostrEvent) => {
    sent.push(event);
    for (const { to, hear } of Array.from(listeners)) if (event.tags.some(t => t[0] === 'p' && t[1] === to)) hear(event);
    return 1;
  }),
}));

import { LiveHost, MOST_GUESTS, MOST_KNOCKS, MOST_VIEWERS, type Viewer } from './host';
import { videoBits } from './rtc';
import { isOneCall, pass, readJoin, sealJoin } from './signals';
import type { Hidden } from './hidden';
import { watchDirect, type Place, type Watching } from './watch';

// The two ends of a channel. What one says, the other hears at once.
interface End { hear: Map<string, ((e: { data: string }) => void)[]>; said: unknown[]; addEventListener: (name: string, act: (e: { data: string }) => void) => void; send: (data: string) => void; fire: (name: string, data?: string) => void }
function pair(): [End, End] {
  const end = (): End => ({
    hear: new Map(), said: [],
    addEventListener(name, act) { this.hear.set(name, [...this.hear.get(name) ?? [], act]); },
    send() {},
    fire(name, data = '') { for (const act of this.hear.get(name) ?? []) act({ data }); },
  });
  const [a, b] = [end(), end()];
  a.send = data => { a.said.push(JSON.parse(data)); b.fire('message', data); };
  b.send = data => { b.said.push(JSON.parse(data)); a.fire('message', data); };
  return [a, b];
}

class FakeConnection {
  connectionState = 'new';
  iceGatheringState = 'complete';
  localDescription: { sdp: string } | null = null;
  remote = '';
  lines: { kind: string; sent: unknown; bits?: number }[] = [];
  private hear = new Map<string, ((e: object) => void)[]>();
  addEventListener(name: string, act: (e: object) => void) { this.hear.set(name, [...this.hear.get(name) ?? [], act]); }
  removeEventListener() {}
  fire(name: string, detail: object = {}) { for (const act of this.hear.get(name) ?? []) act(detail); }
  addTransceiver(kind: string) { this.lines.push({ kind, sent: null }); }
  ends = pair();
  createDataChannel() { return this.ends[0]; }
  getTransceivers() {
    if (this.lines.length === 0) this.lines = [{ kind: 'video', sent: null }, { kind: 'audio', sent: null }];
    return this.lines.map(line => ({ receiver: { track: { kind: line.kind } }, direction: '', sender: { replaceTrack: async (t: unknown) => { line.sent = t; } } }));
  }
  getSenders() {
    return this.lines.map(line => ({
      track: line.sent && { kind: line.kind }, getParameters: () => ({ encodings: [{}] }),
      setParameters: async (p: { encodings: { maxBitrate: number }[] }) => { line.bits = p.encodings[0].maxBitrate; },
    }));
  }
  async createOffer() { return { type: 'offer', sdp: 'v=0 offer' }; }
  async createAnswer() { return { type: 'answer', sdp: 'v=0 answer' }; }
  async setLocalDescription(d: { sdp: string }) { this.localDescription = d; }
  async setRemoteDescription(d: { sdp: string }) { this.remote = d.sdp; }
  close() { this.connectionState = 'closed'; }
  become(state: string) { this.connectionState = state; this.fire('connectionstatechange'); }
}
const made: FakeConnection[] = [];

const HOST = generateSecretKey();
const ROOM = generateSecretKey();
const ADDRESS = `30311:${getPublicKey(HOST)}:one`;
const live = { address: ADDRESS, direct: getPublicKey(ROOM), relays: ['wss://one.test'] };
const signAs = (key: Uint8Array) => async (post: { kind: number; content: string; tags: string[][] }) =>
  finalizeEvent({ ...post, created_at: Math.floor(Date.now() / 1000) }, key) as NostrEvent;

let hosts: LiveHost[] = [];
function goLive(circle: Uint8Array[], others = false) {
  const seen: Viewer[][] = [];
  const knocks: string[][] = [];
  const reactions: string[] = [];
  const guests: [string, boolean][] = [];
  const allowed = new Set(circle.map(key => getPublicKey(key)));
  const host = new LiveHost({
    address: ADDRESS, relays: live.relays, key: ROOM, mayWatch: async who => allowed.has(who) || (others && 'ask'), onKnocks: list => { knocks.push(list); }, onReaction: emoji => { reactions.push(emoji); },
    onGuest: (who, tracks) => { guests.push([who, tracks !== null]); },
    track: kind => ({ kind }) as MediaStreamTrack, onViewers: viewers => { seen.push(viewers); },
  });
  hosts.push(host);
  return { host, seen, knocks, reactions, guests };
}
function watch(key: Uint8Array, sign = signAs(key)) {
  const states: Watching[] = [];
  const places: Place[] = [];
  const hidden: Hidden[] = [];
  const leave = watchDirect({
    live, sign, onStream: () => {}, onChange: state => { states.push(state); }, onScreen: place => { places.push(place); }, onHidden: h => { hidden.push(h); },
  });
  return { states, places, hidden, leave };
}
const settle = async () => { for (let i = 0; i < 30; i++) await vi.advanceTimersByTimeAsync(1); };

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal('RTCPeerConnection', class extends FakeConnection { constructor() { super(); made.push(this); } });
  vi.stubGlobal('MediaStream', class { addTrack() {} });
  listeners.clear();
  sent.length = 0;
  made.length = 0;
  hosts = [];
});
afterEach(() => {
  for (const host of hosts) host.close();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('a live from one computer to another', () => {
  it('lets in whoever the host follows, and tells no relay who that is', async () => {
    const friend = generateSecretKey();
    const { host, seen } = goLive([friend]);
    const { states, leave } = watch(friend);
    await settle();
    expect(states).toEqual(['asking', 'connecting']);
    const [viewerSide, hostSide] = made;
    expect([viewerSide.remote, hostSide.remote]).toEqual(['v=0 answer', 'v=0 offer']);
    expect(hostSide.lines).toMatchObject([{ kind: 'video', sent: { kind: 'video' } }, { kind: 'audio', sent: { kind: 'audio' } }]);
    hostSide.become('connected');
    viewerSide.become('connected');
    expect(states.at(-1)).toBe('on');
    expect(seen.at(-1)).toEqual([{ pubkey: getPublicKey(friend), watching: true }]);
    expect(hostSide.lines[0].bits).toBe(1_500_000);
    expect(JSON.stringify(sent)).not.toContain(getPublicKey(friend));
    expect(JSON.stringify(sent)).not.toContain('offer');
    host.sendAway(getPublicKey(friend));
    expect(seen.at(-1)).toEqual([]);
    leave();
    expect(viewerSide.connectionState).toBe('closed');
  });

  it('turns others away, and those who were removed', async () => {
    const [friend, stranger] = [generateSecretKey(), generateSecretKey()];
    const { host } = goLive([friend]);
    const { states } = watch(stranger);
    await settle();
    expect(states).toEqual(['asking', 'circle']);
    host.sendAway(getPublicKey(friend));
    const again = watch(friend);
    await settle();
    expect(again.states.at(-1)).toBe('circle');
  });

  it('has room for a few', async () => {
    const friends = Array.from({ length: MOST_VIEWERS + 1 }, () => generateSecretKey());
    goLive(friends);
    const all = [];
    for (const friend of friends) { all.push(watch(friend)); await settle(); }
    expect(all.map(w => w.states.at(-1))).toEqual([...Array(MOST_VIEWERS).fill('connecting'), 'full']);
  });

  it('takes nobody at their word', async () => {
    const [friend, stranger] = [generateSecretKey(), generateSecretKey()];
    const { seen } = goLive([friend]);
    // The pass of a friend, sent on by somebody else
    const stolen = await signAs(friend)(pass(ADDRESS, live.direct, getPublicKey(generateSecretKey())));
    const { states } = watch(stranger, async () => stolen);
    await settle();
    expect(states).toEqual(['asking']);
    await vi.advanceTimersByTimeAsync(40_000);
    expect(states).toEqual(['asking', 'silent']);
    expect(seen).toEqual([]);
  });

  it('says when nothing comes back, or when the user does not sign', async () => {
    const quiet = watch(generateSecretKey());
    const unsigned = watch(generateSecretKey(), async () => { throw new Error('no'); });
    await vi.advanceTimersByTimeAsync(40_000);
    expect(quiet.states).toEqual(['asking', 'silent']);
    expect(unsigned.states).toEqual(['asking', 'unsigned']);
  });

  it('gives a place back when the connection never comes, and tells the viewer', async () => {
    const friend = generateSecretKey();
    const { seen } = goLive([friend]);
    const { states } = watch(friend);
    await settle();
    expect(seen.at(-1)).toHaveLength(1);
    await vi.advanceTimersByTimeAsync(41_000);
    expect(states.at(-1)).toBe('blocked');
    expect(seen.at(-1)).toEqual([]);
  });
});

// Someone who watches, with the channel between the two sides open
async function seated(key: Uint8Array) {
  const at = made.length;
  const one = watch(key);
  await settle();
  const [mine, hosts] = [made[at], made[at + 1]];
  hosts.fire('datachannel', { channel: mine.ends[1] });
  mine.become('connected');
  hosts.become('connected');
  mine.ends[0].fire('open');
  return { ...one, mine, hosts, pubkey: getPublicKey(key), says: (what: unknown) => mine.ends[0].send(JSON.stringify(what)) };
}
const camera = { kind: 'video' } as MediaStreamTrack;
const microphone = { kind: 'audio' } as MediaStreamTrack;

describe('on the screen of a live', () => {
  it('asks, is brought in, sends a camera, and is taken off again', async () => {
    const key = generateSecretKey();
    const { host, seen, guests } = goLive([key]);
    const guest = await seated(key);
    expect(seen.at(-1)).toEqual([{ pubkey: guest.pubkey, watching: true, can: true }]);
    guest.leave.raiseHand(true);
    expect(seen.at(-1)![0].hand).toBe(true);
    host.invite(guest.pubkey);
    expect(guest.places).toEqual(['asked', 'invited']);
    expect(guest.mine.lines.every(line => !line.sent)).toBe(true); // nothing goes out before the guest says so
    await guest.leave.comeOn({ video: camera, audio: microphone });
    await settle();
    expect(guest.places).toEqual(['asked', 'invited', 'coming', 'on']);
    expect(guest.mine.lines).toMatchObject([{ sent: camera }, { sent: microphone }]);
    expect(guests).toEqual([[guest.pubkey, true]]);
    expect(seen.at(-1)![0]).toMatchObject({ guest: true });
    host.offStage(guest.pubkey);
    await settle();
    expect(guest.places.at(-1)).toBe('away');
    expect(guest.mine.lines.every(line => line.sent === null)).toBe(true);
    expect(guests.at(-1)).toEqual([guest.pubkey, false]);
    expect(guest.states.at(-1)).toBe('on'); // and goes on watching
  });

  it('is only for those who were invited', async () => {
    const key = generateSecretKey();
    const { guests } = goLive([key]);
    const guest = await seated(key);
    await expect(guest.leave.comeOn({ video: camera, audio: null })).rejects.toThrow();
    guest.says({ stage: 'v=0 mine' });
    await settle();
    expect(guests).toEqual([]);
    expect(guest.hosts.remote).toBe('v=0 offer');
  });

  it('can be refused or taken back, and ends when the guest leaves', async () => {
    const key = generateSecretKey();
    const { host, seen, guests } = goLive([key]);
    const guest = await seated(key);
    guest.leave.raiseHand(true);
    guest.leave.raiseHand(false);
    expect(seen.at(-1)![0].hand).toBeUndefined();
    guest.leave.raiseHand(true);
    host.offStage(guest.pubkey);
    expect(guest.places).toEqual(['asked', 'away', 'asked', 'away']);
    host.invite(guest.pubkey);
    await guest.leave.comeOn({ video: null, audio: microphone });
    await settle();
    guest.hosts.become('closed');
    expect(guests).toEqual([[guest.pubkey, true], [guest.pubkey, false]]);
    expect(seen.at(-1)).toEqual([]);
  });

  it('has room for a few', async () => {
    const all = Array.from({ length: MOST_GUESTS + 1 }, () => generateSecretKey());
    const { host, guests } = goLive(all);
    const seats = [];
    for (const key of all) {
      const guest = await seated(key);
      seats.push(guest);
      host.invite(guest.pubkey);
      await guest.leave.comeOn({ video: camera, audio: null }).catch(() => {});
      await settle();
    }
    expect(guests).toHaveLength(MOST_GUESTS);
    expect(seats.at(-1)!.places).toEqual([]);
  });

  it('hides from the chat what the host wants, also for those who come later', async () => {
    const [one, two] = [generateSecretKey(), generateSecretKey()];
    const { host } = goLive([one, two]);
    const first = await seated(one);
    const hidden = { messages: ['ab'.repeat(32)], people: ['cd'.repeat(32)] };
    host.hide(hidden);
    const second = await seated(two);
    expect([first.hidden.at(-1), second.hidden.at(-1)]).toEqual([hidden, hidden]);
  });
});

describe('reactions', () => {
  it('go to everyone in the live, each only once in a while, and nothing else does', async () => {
    const [one, two] = [generateSecretKey(), generateSecretKey()];
    const { host, reactions } = goLive([one, two]);
    const channel = () => {
      const hear: ((e: { data: string }) => void)[] = [];
      return { send: vi.fn(), addEventListener: (name: string, act: (e: { data: string }) => void) => { if (name === 'message') hear.push(act); }, says: (what: unknown) => { for (const act of hear) act({ data: JSON.stringify(what) }); } };
    };
    const channels = [];
    for (const key of [one, two]) {
      watch(key);
      await settle();
      const c = channel();
      made.at(-1)!.fire('datachannel', { channel: c });
      channels.push(c);
    }
    const [first, second] = channels;
    first.send.mockClear();
    second.send.mockClear();
    first.says({ react: '🔥' });
    first.says({ react: '🔥' }); // too soon
    await vi.advanceTimersByTimeAsync(200);
    first.says({ react: '<b>' });
    await vi.advanceTimersByTimeAsync(200);
    first.says(null);
    expect(reactions).toEqual(['🔥']);
    expect(second.send.mock.calls).toEqual([['{"react":"🔥"}']]);
    expect(first.send).not.toHaveBeenCalled();
    host.react('👏');
    expect(first.send).toHaveBeenCalledWith('{"react":"👏"}');
  });
});

describe('someone at the door', () => {
  const one = () => { const key = generateSecretKey(); return { key, pubkey: getPublicKey(key) }; };

  it('waits, learns nothing about the host, and comes in when the host says so', async () => {
    const guest = one();
    const { host, seen, knocks } = goLive([], true);
    const { states } = watch(guest.key);
    await settle();
    expect(states).toEqual(['asking', 'knocking']);
    expect(knocks).toEqual([[guest.pubkey]]);
    expect(made).toHaveLength(1); // only the side of the guest
    await vi.advanceTimersByTimeAsync(60_000);
    expect(states).toEqual(['asking', 'knocking']);
    expect(knocks).toEqual([[guest.pubkey]]);
    await host.letIn(guest.pubkey);
    await settle();
    expect(states.at(-1)).toBe('connecting');
    expect(knocks.at(-1)).toEqual([]);
    made[1].become('connected');
    expect(seen.at(-1)).toEqual([{ pubkey: guest.pubkey, watching: true }]);
    const again = watch(guest.key); // their computer started again
    await settle();
    expect(again.states.at(-1)).toBe('connecting');
  });

  it('is told when the answer is no, also the next time', async () => {
    const guest = one();
    const { host, knocks } = goLive([], true);
    const first = watch(guest.key);
    await settle();
    host.decline(guest.pubkey);
    const second = watch(guest.key);
    await settle();
    expect([first.states.at(-1), second.states.at(-1)]).toEqual(['declined', 'declined']);
    expect(knocks).toEqual([[guest.pubkey], []]);
  });

  it('gives up when nobody answers, and goes off the list when they leave', async () => {
    const [stays, leaves] = [one(), one()];
    const { knocks } = goLive([], true);
    const { states } = watch(stays.key);
    const other = watch(leaves.key);
    await settle();
    other.leave();
    await vi.advanceTimersByTimeAsync(60_000);
    expect(knocks.at(-1)).toEqual([stays.pubkey]);
    await vi.advanceTimersByTimeAsync(300_000);
    expect(states.at(-1)).toBe('unheard');
    expect(knocks.at(-1)).toEqual([]);
  });

  it('is one of a few, until the host wants no more requests', async () => {
    const { host, knocks } = goLive([], true);
    const all = [];
    for (let i = 0; i <= MOST_KNOCKS; i++) { all.push(watch(one().key)); await settle(); }
    expect(all.at(-1)!.states.at(-1)).toBe('full');
    expect(knocks.at(-1)).toHaveLength(MOST_KNOCKS);
    host.closeDoor();
    const late = watch(one().key);
    await settle();
    expect(knocks.at(-1)).toEqual([]);
    expect([all[0].states.at(-1), late.states.at(-1)]).toEqual(['circle', 'circle']);
  });

  it('hears that the live is over', async () => {
    const { host } = goLive([], true);
    const { states } = watch(one().key);
    await settle();
    host.close();
    await settle();
    expect(states.at(-1)).toBe('over');
  });
});

describe('who may ask', () => {
  const key = generateSecretKey();
  const me = getPublicKey(key);
  const room = getPublicKey(ROOM);
  const reply = generateSecretKey();
  const ask = async (address = ADDRESS, to = room, from = getPublicKey(reply), change: Partial<NostrEvent> = {}) =>
    sealJoin(reply, room, 'v=0 x', { ...await signAs(key)(pass(address, to, from)), ...change });

  it('proves it for this live, this moment and this key', async () => {
    expect(readJoin(await ask(), ROOM, ADDRESS)).toEqual({ who: me, reply: getPublicKey(reply), offer: 'v=0 x' });
    expect(readJoin(await ask(`${ADDRESS}x`), ROOM, ADDRESS)).toBeNull();
    expect(readJoin(await ask(ADDRESS, me), ROOM, ADDRESS)).toBeNull();
    expect(readJoin(await ask(ADDRESS, room, me), ROOM, ADDRESS)).toBeNull();
    expect(readJoin(await ask(ADDRESS, room, getPublicKey(reply), { pubkey: getPublicKey(HOST) }), ROOM, ADDRESS)).toBeNull();
    expect(readJoin(await ask(), generateSecretKey(), ADDRESS)).toBeNull();
    const event = await ask();
    vi.setSystemTime(Date.now() + 600_000);
    expect(readJoin(event, ROOM, ADDRESS)).toBeNull();
  });
});

describe('a call', () => {
  it('has one picture, one sound and one line for messages at most', () => {
    const lines = (...kinds: string[]) => ['v=0', ...kinds.map(kind => `m=${kind} 9 UDP/TLS/RTP/SAVPF 96`)].join('\r\n');
    expect([lines('audio', 'video', 'application'), lines('application')].map(isOneCall)).toEqual([true, true]);
    expect([lines('video', 'video'), lines('audio', 'video', 'application', 'text')].map(isOneCall)).toEqual([false, false]);
  });
});

describe('what each viewer gets', () => {
  it('is less when more people watch, within limits', () => {
    expect([0, 1, 2, 4, 8, 40].map(videoBits)).toEqual([1_500_000, 1_500_000, 1_500_000, 1_000_000, 500_000, 250_000]);
  });
});
