import { fit, HEIGHT, layoutOf, WIDTH, type Tile } from './layout';

// The computer of the host makes one picture and one sound out of those of several people. Everyone who watches gets that:
// it costs the host no more to send than a picture of their own, and guests and viewers do not learn each other's addresses.

// Hands out the frames of a track one by one, also while the tab is behind others, where Chrome slows everything down that waits for a clock
interface Processor { readable: ReadableStream<VideoFrame> }
const processorOf = () => (globalThis as { MediaStreamTrackProcessor?: new (init: { track: MediaStreamTrack }) => Processor }).MediaStreamTrackProcessor;

export const canStage = (): boolean => processorOf() !== undefined;

const FRAMES = 30;             // a second
const STILL_MS = 1000;         // with no camera on, the picture is painted this often
const LONGEST_NAME = 24;

export interface Person {
  id: string;
  video: MediaStreamTrack | null;
  audio: MediaStreamTrack | null;
  whole: boolean;              // a screen: nothing of it is cut off
  heardHere: boolean;          // a guest: the host hears them too
}

interface OnStage extends Person {
  name: string;
  frames: ReadableStreamDefaultReader<VideoFrame> | null;
  frame: VideoFrame | null;
  source: MediaStreamAudioSourceNode | null;
  volume: GainNode;
  speaker: HTMLAudioElement | null;
}

const EVERYONE = '';

export class Stage {
  readonly picture: MediaStreamTrack;
  private canvas = document.createElement('canvas');
  private pen: CanvasRenderingContext2D;
  private audio = new AudioContext();
  private people = new Map<string, OnStage>();
  private names = new Map<string, string>();
  private sounds = new Map<string, MediaStreamAudioDestinationNode>();
  private large: string | null = null;
  private painted = 0;
  private late: ReturnType<typeof setTimeout> | undefined;
  private still: ReturnType<typeof setInterval>;

  constructor() {
    this.canvas.width = WIDTH;
    this.canvas.height = HEIGHT;
    this.pen = this.canvas.getContext('2d', { alpha: false })!;
    this.picture = this.canvas.captureStream(FRAMES).getVideoTracks()[0];
    this.sounds.set(EVERYONE, this.audio.createMediaStreamDestination());
    this.still = setInterval(() => this.paint(), STILL_MS);
    void this.audio.resume().catch(() => { /* it starts with the next click */ });
    this.paint();
  }

  // Someone new, or another camera or microphone of someone who is there
  put(person: Person): void {
    const before = this.people.get(person.id);
    const now: OnStage = before ?? {
      ...person, video: null, audio: null, name: this.names.get(person.id) ?? '', frames: null, frame: null, source: null, volume: this.audio.createGain(), speaker: null,
    };
    now.whole = person.whole;
    this.people.set(person.id, now);
    if (now.video !== person.video) {
      now.video = person.video;
      this.stopFrames(now);
      if (person.video) void this.readFrames(now, person.video);
    }
    if (now.audio !== person.audio) {
      now.audio = person.audio;
      this.silence(now);
      if (person.audio) this.listen(now, person.audio);
    }
    if (!before) this.wire();
    this.paint();
  }

  remove(id: string): void {
    const person = this.people.get(id);
    if (!person) return;
    this.people.delete(id);
    this.leave(person);
    this.sounds.get(id)?.stream.getTracks().forEach(t => t.stop());
    this.sounds.delete(id);
    if (this.large === id) this.large = null;
    this.wire();
    this.paint();
  }

  name(id: string, name: string): void {
    this.names.set(id, name);
    const person = this.people.get(id);
    if (!person || person.name === name) return;
    person.name = name;
    this.paint();
  }

  // One person large, or all the same
  show(large: string | null): void {
    this.large = large;
    this.paint();
  }

  quiet(id: string, on: boolean): void {
    const person = this.people.get(id);
    if (!person) return;
    person.volume.gain.value = on ? 0 : 1;
    if (person.speaker) person.speaker.muted = on;
  }

  // What someone hears: all but themselves, or their own voice would come back to them
  soundFor(id: string): MediaStreamTrack | null {
    return (this.sounds.get(id) ?? this.sounds.get(EVERYONE))?.stream.getAudioTracks()[0] ?? null;
  }

  close(): void {
    clearInterval(this.still);
    clearTimeout(this.late);
    for (const person of this.people.values()) this.leave(person);
    this.people.clear();
    this.picture.stop();
    void this.audio.close().catch(() => { /* it is closed */ });
  }

  private leave(person: OnStage): void {
    this.stopFrames(person);
    this.silence(person);
    person.volume.disconnect();
  }

  private listen(person: OnStage, track: MediaStreamTrack): void {
    const stream = new MediaStream([track]);
    if (person.heardHere) { // Chrome also hands on the sound of a connection only once something plays it
      person.speaker = new Audio();
      person.speaker.srcObject = stream;
      person.speaker.muted = person.volume.gain.value === 0;
      void person.speaker.play().catch(() => { /* it starts with the next click */ });
    }
    person.source = this.audio.createMediaStreamSource(stream);
    person.source.connect(person.volume);
  }

  private silence(person: OnStage): void {
    person.source?.disconnect();
    person.source = null;
    if (person.speaker) { person.speaker.pause(); person.speaker.srcObject = null; }
    person.speaker = null;
  }

  private wire(): void {
    for (const { id, heardHere } of this.people.values()) if (heardHere && !this.sounds.has(id)) this.sounds.set(id, this.audio.createMediaStreamDestination());
    for (const person of this.people.values()) {
      person.volume.disconnect();
      for (const [who, sound] of this.sounds) if (who !== person.id) person.volume.connect(sound);
    }
  }

  private stopFrames(person: OnStage): void {
    const { frames } = person;
    person.frames = null;
    person.frame?.close();
    person.frame = null;
    void frames?.cancel().catch(() => { /* it is over */ });
  }

  private async readFrames(person: OnStage, track: MediaStreamTrack): Promise<void> {
    const frames = new (processorOf()!)({ track }).readable.getReader();
    person.frames = frames;
    // A guest who turns the camera off: no frame comes, and the last one must not stay
    track.addEventListener('mute', () => {
      if (person.frames !== frames) return;
      person.frame?.close();
      person.frame = null;
      this.paint();
    });
    try {
      for (;;) {
        const { value, done } = await frames.read();
        if (done || person.frames !== frames) { value?.close(); break; }
        person.frame?.close();
        person.frame = value;
        this.paint();
      }
    } catch { /* the camera went away */ }
    if (person.frames === frames) { this.stopFrames(person); this.paint(); }
  }

  private paint(): void {
    const wait = this.painted + 1000 / FRAMES - 2 - performance.now();
    if (wait > 0) { // the last change is painted too, as on a screen where nothing moves after it
      this.late ??= setTimeout(() => { this.late = undefined; this.paint(); }, wait);
      return;
    }
    clearTimeout(this.late);
    this.late = undefined;
    this.painted = performance.now();
    const { pen } = this;
    pen.fillStyle = '#18181b';
    pen.fillRect(0, 0, WIDTH, HEIGHT);
    for (const tile of layoutOf(Array.from(this.people.keys()), this.large)) this.paintTile(tile, this.people.get(tile.id)!);
  }

  private paintTile(tile: Tile, person: OnStage): void {
    const { pen } = this;
    const alone = this.people.size === 1;
    pen.save();
    pen.beginPath();
    pen.roundRect(tile.x, tile.y, tile.w, tile.h, alone ? 0 : 14);
    pen.clip();
    pen.fillStyle = '#27272a';
    pen.fillRect(tile.x, tile.y, tile.w, tile.h);
    const { frame } = person;
    const name = person.name.length > LONGEST_NAME ? `${person.name.slice(0, LONGEST_NAME)}...` : person.name;
    if (frame) {
      const f = fit(tile, frame.displayWidth, frame.displayHeight, person.whole);
      pen.drawImage(frame, f.sx, f.sy, f.sw, f.sh, f.x, f.y, f.w, f.h);
    } else {
      const size = Math.min(tile.w, tile.h) / 4;
      pen.fillStyle = `hsl(${parseInt(person.id.slice(0, 4), 16) % 360 || 0} 55% 45%)`;
      pen.beginPath();
      pen.arc(tile.x + tile.w / 2, tile.y + tile.h / 2, size, 0, 2 * Math.PI);
      pen.fill();
      pen.fillStyle = '#ffffff';
      pen.font = `600 ${Math.round(size * 0.8)}px system-ui, sans-serif`;
      pen.textAlign = 'center';
      pen.textBaseline = 'middle';
      pen.fillText(name.slice(0, 2).toUpperCase(), tile.x + tile.w / 2, tile.y + tile.h / 2);
    }
    if (!alone && name) {
      const size = tile.w > 400 ? 20 : 15;
      pen.font = `600 ${size}px system-ui, sans-serif`;
      pen.textAlign = 'left';
      pen.textBaseline = 'middle';
      const width = Math.min(pen.measureText(name).width + 16, tile.w - 16);
      pen.fillStyle = 'rgba(0, 0, 0, 0.6)';
      pen.beginPath();
      pen.roundRect(tile.x + 8, tile.y + tile.h - size - 20, width, size + 12, 8);
      pen.fill();
      pen.fillStyle = '#ffffff';
      pen.fillText(name, tile.x + 16, tile.y + tile.h - size / 2 - 14, width - 16);
    }
    pen.restore();
  }
}
