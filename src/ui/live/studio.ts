import type { default as NDK, NDKEvent } from '@nostr-dev-kit/ndk';
import { bytesToHex } from '@noble/hashes/utils.js';
import { generateSecretKey, getPublicKey, type NostrEvent } from 'nostr-tools';
import { useSyncExternalStore } from 'react';
import { addressOf } from '../../core/events/deletion';
import { onPublished } from '../../core/events/fetch';
import { ownLive, type OwnLive } from '../../core/events/live';
import { sendTo, signPost } from '../../core/events/publish';
import { cleanPubkeys } from '../../core/feed/wot';
import { LiveHost, type GuestTracks, type Viewer } from '../../core/live/host';
import { canStage, Stage } from '../../core/live/stage';
import { DEFAULT_RELAYS } from '../../core/ndk/config';
import { plain } from '../../core/relays/others';
import { getBlocks } from '../../core/store/blocks';
import { getMutes } from '../../core/store/mutes';
import { beat, clearOnAir, saveOnAir, stopBeat } from '../../core/store/onAir';
import { getSavedRelays } from '../../core/store/relays';
import { NOTHING_HIDDEN, type Hidden } from '../../core/live/hidden';
import { setHidden } from './moderation';
import { floatReaction, forgetReactions } from './Reactions';

const AGAIN_MS = 20 * 60_000;  // others count a live as over an hour after its last word
const BEAT_MS = 20_000;
const RELAYS = 6;
const SIZE = { width: { ideal: 1280 }, height: { ideal: 720 }, frameRate: { ideal: 30, max: 30 } };

export type Picture = 'camera' | 'screen' | 'none';

export interface Studio {
  picture: Picture;
  stream: MediaStream | null;  // what the user sees of themselves
  microphone: boolean;
  onAir: { pubkey: string; address: string; event: NDKEvent; ending: boolean } | null;
  viewers: Viewer[];
  knocks: string[] | null;     // who asks to come in; null: nobody can ask
  guests: string[];            // on the screen, next to the user
  large: string | null;        // the one that is shown large; null: Nostru chooses
  quiet: string[];             // guests that nobody hears
}

const OFF: Studio = { picture: 'none', stream: null, microphone: false, onAir: null, viewers: [], knocks: null, guests: [], large: null, quiet: [] };

// One for the whole tab: the live goes on while the user looks at something else in Nostru, or while Nostru is locked.
// It never holds the account's key: it borrows the open account to announce the live, and only while one is open.
let studio = OFF;
let video: MediaStreamTrack | null = null;
let sound: MediaStreamTrack | null = null;
let host: LiveHost | null = null;
let hidden: Hidden = NOTHING_HIDDEN;
let stage: Stage | null = null; // only while there is a guest
let announced: { live: OwnLive; at: number } | null = null;
let circle = new Set<string>();
let account: { ndk: NDK; pubkey: string } | null = null;
let timer: ReturnType<typeof setInterval> | undefined;
let stopCircle = () => {};
let visit = 0; // grows when the user leaves: a camera that Chrome allows after that is not theirs any more
const watchers = new Set<() => void>();

function set(change: Partial<Studio>): void {
  studio = { ...studio, ...change };
  for (const tell of watchers) tell();
}

function watch(tell: () => void): () => void {
  watchers.add(tell);
  return () => { watchers.delete(tell); };
}

export const useStudio = (): Studio => useSyncExternalStore(watch, () => studio);

const mine = () => (account && studio.onAir?.pubkey === account.pubkey ? account : null);

export type Step = 'signing' | 'sending';

async function announce(status: 'live' | 'ended', onStep?: (step: Step) => void): Promise<NDKEvent | null> {
  const by = mine() ?? (studio.onAir ? null : account);
  if (!by || !announced) return null;
  onStep?.('signing');
  const event = await signPost(by.ndk, ownLive(announced.live, status));
  if (!announced) return null; // the user gave up meanwhile
  onStep?.('sending');
  await sendTo(by.ndk, event, announced.live.relays);
  announced.at = Date.now();
  return event;
}

let saying = false;
async function sayAgain(): Promise<void> {
  if (saying || !studio.onAir || studio.onAir.ending || !announced || Date.now() - announced.at < AGAIN_MS) return;
  saying = true;
  try {
    const event = await announce('live');
    if (event && studio.onAir) {
      set({ onAir: { ...studio.onAir, event } });
      await saveOnAir(studio.onAir.pubkey, event.rawEvent() as NostrEvent);
    }
  } catch { /* at the next look */ } finally {
    saying = false;
  }
}

// Which account is open now. null: none, or another view.
export function lendAccount(ndk: NDK | null, pubkey: string): () => void {
  account = ndk ? { ndk, pubkey } : null;
  void sayAgain();
  return () => { account = null; };
}

function show(): void {
  const tracks = [stage ? stage.picture : video].filter(t => t !== null);
  set({ stream: tracks.length ? new MediaStream(tracks) : null });
}

function putMyself(): void {
  const id = studio.onAir?.pubkey;
  if (!stage || !id) return;
  stage.put({ id, video, audio: sound, whole: studio.picture === 'screen', heardHere: false });
  // A screen is there to be read
  stage.show(studio.large ?? (studio.picture === 'screen' ? id : null));
}

// With the first guest, the viewers get the picture and the sound of all; without one, those of the user as before
async function onGuest(who: string, tracks: GuestTracks | null): Promise<void> {
  if (tracks) {
    stage ??= new Stage();
    putMyself();
    stage.put({ id: who, ...tracks, whole: false, heardHere: true });
    stage.quiet(who, false);
  } else {
    stage?.remove(who);
  }
  const guests = tracks ? [...studio.guests.filter(g => g !== who), who] : studio.guests.filter(g => g !== who);
  set({ guests, large: studio.large === who && !tracks ? null : studio.large, quiet: studio.quiet.filter(g => g !== who) });
  let before: Stage | null = null;
  if (guests.length === 0) { before = stage; stage = null; set({ large: null }); }
  putMyself();
  show();
  await Promise.all([host?.retrack('video'), host?.retrack('audio')]);
  before?.close();
}

// A message of the chat, or all that someone writes there
export function hideFromChat(what: { message?: string; person?: string }): void {
  if (!host || !studio.onAir) return;
  hidden = {
    messages: what.message ? [...hidden.messages, what.message] : hidden.messages,
    people: what.person && what.person !== studio.onAir.pubkey ? [...hidden.people, what.person] : hidden.people,
  };
  setHidden(studio.onAir.address, hidden);
  host.hide(hidden);
}

export const invite = (pubkey: string) => { if (canStage()) host?.invite(pubkey); };
export const offStage = (pubkey: string) => host?.offStage(pubkey);
export const nameOnStage = (pubkey: string, name: string) => stage?.name(pubkey, name);

export function showLarge(pubkey: string | null): void {
  set({ large: pubkey });
  putMyself();
}

export function quieten(pubkey: string, on: boolean): void {
  stage?.quiet(pubkey, on);
  set({ quiet: on ? [...studio.quiet, pubkey] : studio.quiet.filter(g => g !== pubkey) });
}

async function putVideo(track: MediaStreamTrack | null, picture: Picture): Promise<void> {
  const before = video;
  video = track;
  // "Stop sharing" of Chrome, or a camera that was unplugged
  track?.addEventListener('ended', () => { if (video === track) void putVideo(null, 'none'); });
  set({ picture });
  putMyself();
  show();
  if (!stage) await host?.retrack('video');
  before?.stop();
}

const stop = (stream: MediaStream) => { for (const track of stream.getTracks()) track.stop(); };

export async function takePicture(picture: Picture): Promise<void> {
  if (picture === 'none') { await putVideo(null, picture); return; }
  const during = visit;
  const stream = picture === 'camera'
    ? await navigator.mediaDevices.getUserMedia({ video: SIZE })
    : await navigator.mediaDevices.getDisplayMedia({ video: { frameRate: { ideal: 15, max: 30 } }, audio: false });
  if (during !== visit) { stop(stream); return; }
  await putVideo(stream.getVideoTracks()[0] ?? null, picture);
}

export async function switchMicrophone(on: boolean): Promise<void> {
  if (on && (!sound || sound.readyState === 'ended')) {
    const during = visit;
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    if (during !== visit) { stop(stream); return; }
    sound = stream.getAudioTracks()[0] ?? null;
    const track = sound;
    track?.addEventListener('ended', () => { if (sound === track) set({ microphone: false }); });
    putMyself();
    if (!stage) await host?.retrack('audio');
  }
  if (sound) sound.enabled = on;
  set({ microphone: on && sound !== null });
}

function dark(): void {
  visit++;
  stage?.close();
  stage = null;
  video?.stop();
  sound?.stop();
  video = null;
  sound = null;
}

// The user left before the live began
export function leaveStudio(): void {
  if (studio.onAir) return;
  dark();
  announced = null;
  studio = OFF;
  for (const tell of watchers) tell();
}

const stay = (e: BeforeUnloadEvent) => { e.preventDefault(); };

export async function goLive(title: string, follows: string[], onStep?: (step: Step) => void, ask = false): Promise<NDKEvent> {
  if (!account) throw new Error('No account is open.');
  if (studio.onAir) return studio.onAir.event;
  const { pubkey } = account;
  const own = (await getSavedRelays(pubkey)).filter(r => r.write).map(r => r.url);
  const relays = Array.from(new Map([...own, ...DEFAULT_RELAYS].map(url => [plain(url), url])).values()).slice(0, RELAYS);
  const key = generateSecretKey();
  const live: OwnLive = {
    id: bytesToHex(generateSecretKey()).slice(0, 16), title, room: getPublicKey(key), starts: Math.floor(Date.now() / 1000), relays, host: pubkey, ask,
  };
  announced = { live, at: 0 };
  const event = await announce('live', onStep).catch(e => { announced = null; throw e; });
  if (!event || announced?.live !== live) throw new Error('The live was not started.');
  const address = addressOf(event)!;
  hidden = NOTHING_HIDDEN;
  setHidden(address, hidden);
  forgetReactions();
  circle = new Set(follows);
  stopCircle = onPublished((who, kind, list) => {
    if (who === pubkey && kind === 3) circle = new Set(cleanPubkeys(list.tags.filter(t => t[0] === 'p').map(t => t[1])));
  });
  host = new LiveHost({
    address,
    relays,
    key,
    mayWatch: async who => {
      if (who === pubkey) return true;
      if (!ask && !circle.has(who)) return false;
      if ([...await getBlocks(pubkey), ...await getMutes(pubkey)].includes(who)) return false;
      return circle.has(who) || 'ask';
    },
    track: (kind, who) => (kind === 'video' ? (stage ? stage.picture : video) : stage ? stage.soundFor(who) : sound),
    onGuest: (who, tracks) => { void onGuest(who, tracks).catch(() => { host?.offStage(who); }); },
    onViewers: viewers => set({ viewers }),
    onReaction: floatReaction,
    onKnocks: knocks => { if (studio.knocks) set({ knocks }); },
  });
  set({ onAir: { pubkey, address, event, ending: false }, viewers: [], knocks: ask ? [] : null });
  window.addEventListener('beforeunload', stay);
  timer = setInterval(() => { void beat(); void sayAgain(); }, BEAT_MS);
  void beat();
  await saveOnAir(pubkey, event.rawEvent() as NostrEvent);
  return event;
}

export const sendAway = (pubkey: string) => host?.sendAway(pubkey);
export const react = (emoji: string) => host?.react(emoji);

export async function changeTitle(title: string): Promise<void> {
  if (!announced || !studio.onAir || studio.onAir.ending) return;
  const { live } = announced;
  announced.live = { ...live, title };
  try {
    const event = await announce('live');
    if (!event || !studio.onAir) return;
    set({ onAir: { ...studio.onAir, event } });
    await saveOnAir(studio.onAir.pubkey, event.rawEvent() as NostrEvent);
  } catch (e) {
    if (announced) announced.live = { ...announced.live, title: live.title };
    throw e;
  }
}

export const letIn = (pubkey: string) => { void host?.letIn(pubkey).catch(() => { /* the connection was not made: they can try again */ }); };
export const decline = (pubkey: string) => host?.decline(pubkey);

// The announcement says so the next time it is made; until then those who ask are told no at once
export function closeDoor(): void {
  host?.closeDoor();
  if (announced) announced.live = { ...announced.live, ask: false };
  set({ knocks: null });
}

// The camera goes off at once. That the live is over is said when the relays can be reached and the account is open;
// otherwise it stays noted, see StillAnnounced.
export async function endLive(): Promise<void> {
  const { onAir } = studio;
  if (!onAir || onAir.ending) return;
  host?.close();
  host = null;
  dark();
  clearInterval(timer);
  stopCircle();
  window.removeEventListener('beforeunload', stay);
  set({ onAir: { ...onAir, ending: true }, knocks: null, guests: [], large: null, quiet: [], stream: null, picture: 'none', microphone: false });
  void stopBeat();
  try {
    if (await announce('ended')) await clearOnAir(onAir.pubkey);
  } catch { /* it stays noted */ } finally {
    announced = null;
    studio = OFF;
    for (const tell of watchers) tell();
  }
}

// A live that was announced from a tab that is gone
export async function endAnnounced(ndk: NDK, pubkey: string, announcement: NostrEvent): Promise<void> {
  const said = (name: string) => announcement.tags.find(t => t[0] === name)?.slice(1) ?? [];
  const relays = said('relays');
  const event = await signPost(ndk, ownLive({
    id: said('d')[0] ?? '', title: said('title')[0] ?? '', room: '', starts: Number(said('starts')[0]) || announcement.created_at, relays, host: pubkey,
  }, 'ended'));
  if (relays.length) await sendTo(ndk, event, relays);
  else await event.publish();
  await clearOnAir(pubkey);
}
