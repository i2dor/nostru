import type { Bytes } from './clean';

// A video from a phone says where it was taken, when and with what. Nostru keeps the picture and the sound as they are
// and wipes everything else in place: what is taken out becomes empty room of the same length, so that the addresses
// inside the file stay right. What is not on the lists below goes, not only what is known to tell something.

export type VideoType = 'video/mp4' | 'video/quicktime' | 'video/webm';
export interface CleanVideo { type: VideoType; hevc: boolean } // hevc: many browsers do not show it

class Broken extends Error {
  constructor() { super('This video is damaged, or made in a way that Nostru does not know.'); }
}

interface Box { name: string; start: number; body: number; end: number }

const view = (b: Bytes) => new DataView(b.buffer, b.byteOffset, b.byteLength);
const text = (b: Bytes, at: number, length = 4) => String.fromCharCode(...b.subarray(at, at + length));
const FIRST = ['ftyp', 'moov', 'mdat', 'wide', 'free', 'skip', 'pnot'];

// By the content of the file, as its name can be wrong
export function videoType(b: Bytes): VideoType | null {
  if (b[0] === 0x1a && b[1] === 0x45 && b[2] === 0xdf && b[3] === 0xa3) return text(b, 0, Math.min(b.length, 80)).includes('webm') ? 'video/webm' : null;
  const name = text(b, 4);
  if (!FIRST.includes(name)) return null;
  if (name !== 'ftyp' || text(b, 8) === 'qt  ') return 'video/quicktime';
  return /^(?:avi[fs]|hei|hev|mif1|msf1|M4A |M4B )/.test(text(b, 8)) ? null : 'video/mp4';
}

// The boxes between two places of the file. Less than eight bytes at the end are no box, and they are wiped.
function boxes(b: Bytes, from: number, to: number): Box[] {
  const v = view(b);
  const found: Box[] = [];
  let at = from;
  while (at + 8 <= to) {
    let size = v.getUint32(at), body = at + 8;
    if (size === 1) {
      if (at + 16 > to) throw new Broken();
      size = Number(v.getBigUint64(at + 8));
      body = at + 16;
    } else if (size === 0) {
      size = to - at;
    }
    if (size < body - at || at + size > to) throw new Broken();
    found.push({ name: text(b, at + 4), start: at, body, end: at + size });
    at += size;
  }
  b.fill(0, at, to);
  return found;
}

function wipe(b: Bytes, box: Box): void {
  b.set([0x66, 0x72, 0x65, 0x65], box.start + 4); // "free"
  b.fill(0, box.body, box.end);
}

// Wipes what is not on the list, and gives the rest
function only(b: Bytes, parent: { body: number; end: number }, names: string): Box[] {
  return boxes(b, parent.body, parent.end).filter(box => {
    if (names.split(' ').includes(box.name)) return true;
    wipe(b, box);
    return false;
  });
}

// The times when it was made and changed, in a box that also says how long it is
function forgetTimes(b: Bytes, { body }: Box): void {
  b.fill(0, body + 4, body + 4 + (b[body] === 1 ? 16 : 8));
}

interface Track { table: Box; sound: boolean; hevc: boolean }

const one = (list: Box[], name: string): Box => {
  const box = list.find(x => x.name === name);
  if (!box) throw new Broken();
  return box;
};

function descriptions(b: Bytes, box: Box, sound: boolean): boolean {
  let hevc = false;
  for (const entry of boxes(b, box.body + 8, box.end)) {
    if (entry.end - entry.body < 20) throw new Broken();
    b.fill(0, entry.body + 12, entry.body + 16); // who made the encoder
    if (sound) continue;
    if (entry.end - entry.body < 78) throw new Broken();
    b.fill(0, entry.body + 42, entry.body + 74); // its name, such as that of a camera
    if (/^(?:hvc1|hev1|dvh1|dvhe)$/.test(entry.name)) hevc = true;
  }
  return hevc;
}

// A track of pictures or of sound; null for any other, which is wiped
function track(b: Bytes, box: Box): Track | null {
  const inside = only(b, box, 'tkhd edts mdia');
  const head = one(inside, 'tkhd');
  const media = one(inside, 'mdia');
  const parts = boxes(b, media.body, media.end);
  const kind = text(b, one(parts, 'hdlr').body + 8);
  if (kind !== 'vide' && kind !== 'soun') return null;
  forgetTimes(b, head);
  for (const part of only(b, media, 'mdhd hdlr minf')) {
    if (part.name === 'mdhd') {
      forgetTimes(b, part);
      const language = part.body + (b[part.body] === 1 ? 32 : 20);
      if (language + 2 <= part.end) b.set([0x55, 0xc4], language); // "und"
    } else if (part.name === 'hdlr') {
      b.fill(0, part.body + 12, part.end);
    }
  }
  const info = only(b, one(parts, 'minf'), 'vmhd smhd hdlr dinf stbl');
  const handler = info.find(x => x.name === 'hdlr');
  if (handler) b.fill(0, handler.body + 12, handler.end);
  for (const places of info.filter(x => x.name === 'dinf')) {
    for (const list of only(b, places, 'dref')) {
      for (const entry of boxes(b, list.body + 8, list.end)) {
        if (entry.end - entry.body < 4) throw new Broken();
        b.set([0, 0, 0, 1], entry.body); // the data is in this file, and nobody reads where it once was
        b.fill(0, entry.body + 4, entry.end);
      }
    }
  }
  const table = one(info, 'stbl');
  const rows = only(b, table, 'stsd stts ctts cslg stss stps stsc stsz stz2 stco co64 sdtp sbgp sgpd');
  const sound = kind === 'soun';
  return { table, sound, hevc: descriptions(b, one(rows, 'stsd'), sound) };
}

type Range = [from: number, to: number];

// Where the pictures or the sound of a track lie. to is Infinity for old sound, whose table does not say its length.
function samples(b: Bytes, { table, sound }: Track): Range[] {
  const v = view(b);
  const rows = boxes(b, table.body, table.end);
  const find = (name: string) => rows.find(x => x.name === name);
  const places = find('stco') ?? find('co64');
  const runs = find('stsc');
  const sizes = find('stsz') ?? find('stz2');
  if (!places || !runs || !sizes) throw new Broken();
  const wide = places.name === 'co64';
  const count = v.getUint32(places.body + 4), changes = v.getUint32(runs.body + 4), all = v.getUint32(sizes.body + 8);
  const same = sizes.name === 'stsz' ? v.getUint32(sizes.body + 4) : 0;
  const bits = sizes.name === 'stsz' ? 32 : b[sizes.body + 7];
  if (places.body + 8 + count * (wide ? 8 : 4) > places.end || runs.body + 8 + changes * 12 > runs.end) throw new Broken();
  if (!same && sizes.body + 12 + Math.ceil((all * bits) / 8) > sizes.end) throw new Broken();
  const sizeAt = (i: number): number => {
    if (same) return same;
    const at = sizes.body + 12;
    if (bits === 32) return v.getUint32(at + i * 4);
    if (bits === 16) return v.getUint16(at + i * 2);
    if (bits === 8) return b[at + i];
    return i % 2 ? b[at + (i >> 1)] & 15 : b[at + (i >> 1)] >> 4;
  };
  const found: Range[] = [];
  let sample = 0, run = 0;
  for (let i = 0; i < count; i++) {
    while (run + 1 < changes && v.getUint32(runs.body + 8 + (run + 1) * 12) <= i + 1) run++;
    const many = changes ? v.getUint32(runs.body + 12 + run * 12) : 0;
    const from = wide ? Number(v.getBigUint64(places.body + 8 + i * 8)) : v.getUint32(places.body + 8 + i * 4);
    if (sound && same === 1) { found.push([from, Infinity]); continue; }
    let to = from;
    for (let n = 0; n < many && sample < all && to <= b.length; n++) to += sizeAt(sample++) || 1;
    found.push([from, to]);
  }
  return found;
}

// Wipes what lies between the pictures and the sound, such as the places that a phone writes down on the way
function wipeBetween(b: Bytes, data: Box[], kept: Range[]): void {
  kept.sort((x, y) => x[0] - y[0]);
  kept.forEach((range, i) => {
    if (range[1] !== Infinity) return;
    const next = kept.slice(i + 1).find(other => other[0] > range[0]);
    range[1] = Math.min(next?.[0] ?? Infinity, data.find(box => range[0] >= box.body && range[0] < box.end)?.end ?? range[0]);
  });
  for (const [from, to] of kept) if (to > from && !data.some(box => from >= box.body && to <= box.end)) throw new Broken();
  for (const box of data) {
    let at = box.body;
    for (const [from, to] of kept) {
      if (to <= at || from >= box.end) continue;
      if (from > at) b.fill(0, at, from);
      at = to;
    }
    b.fill(0, at, box.end);
  }
}

function cleanBoxes(b: Bytes): { hevc: boolean } {
  const top = only(b, { body: 0, end: b.length }, 'ftyp styp moov moof mdat sidx mfra');
  const movie = one(top, 'moov');
  const inPieces = top.some(box => box.name === 'moof');
  const tracks: Track[] = [];
  for (const box of only(b, movie, 'mvhd trak mvex')) {
    if (box.name === 'mvhd') forgetTimes(b, box);
    if (box.name === 'mvex') only(b, box, 'mehd trex');
    if (box.name !== 'trak') continue;
    const found = track(b, box);
    if (found) tracks.push(found);
    else if (inPieces) throw new Error('This video has more in it than pictures and sound, and Nostru cannot take it out. Save it again in another app first.');
    else wipe(b, box);
  }
  if (!tracks.some(t => !t.sound)) throw new Error('There are no moving pictures in this file.');
  if (inPieces) {
    for (const piece of top.filter(box => box.name === 'moof')) {
      for (const part of only(b, piece, 'mfhd traf')) if (part.name === 'traf') only(b, part, 'tfhd tfdt trun sbgp sgpd sdtp');
    }
  } else {
    wipeBetween(b, top.filter(box => box.name === 'mdat'), tracks.flatMap(t => samples(b, t)));
  }
  return { hevc: tracks.some(t => t.hevc) };
}

// WebM is made of elements: a number that says what it is, its length, and what is in it
interface Element { id: number; start: number; body: number; end: number; open: boolean } // open: its length is not written

const SEGMENT = 0x18538067, CLUSTER = 0x1f43b675, INFO = 0x1549a966, TRACKS = 0x1654ae6b, CUES = 0x1c53bb6b, SEEK = 0x114d9b74;
const LARGE = [SEGMENT, CLUSTER, INFO, TRACKS, CUES, SEEK, 0x1254c367, 0x1941a469, 0x1043a770, 0x1a45dfa3]; // those that end an open one

function elements(b: Bytes, from: number, to: number, ends: number[] = []): { list: Element[]; end: number } {
  const list: Element[] = [];
  let at = from;
  while (at < to) {
    const idLength = Math.clz32(b[at]) - 23;
    if (idLength > 4 || at + idLength >= to) throw new Broken();
    let id = 0;
    for (let i = 0; i < idLength; i++) id = id * 256 + b[at + i];
    if (ends.includes(id)) break;
    const sizeAt = at + idLength;
    const length = Math.clz32(b[sizeAt]) - 23;
    if (length > 8 || sizeAt + length > to) throw new Broken();
    let size = b[sizeAt] & (0xff >> length), open = size === 0xff >> length;
    for (let i = 1; i < length; i++) { size = size * 256 + b[sizeAt + i]; open &&= b[sizeAt + i] === 0xff; }
    const body = sizeAt + length;
    let end = body + size;
    if (open) {
      if (id === SEGMENT) end = to;
      else if (id === CLUSTER) end = elements(b, body, to, LARGE).end;
      else throw new Broken();
    }
    if (end > to) {
      if (id !== CLUSTER && id !== SEGMENT) throw new Broken();
      end = to; // a recording that was cut off
    }
    list.push({ id, start: at, body, end, open });
    at = end;
  }
  return { list, end: at };
}

// An element of the same length with nothing in it
function empty(b: Bytes, { start, end }: Element): void {
  const length = end - start;
  b.fill(0, start, end);
  b[start] = 0xec;
  if (length < 129) { b[start + 1] = 0x80 | (length - 2); return; }
  b[start + 1] = 0x01;
  let rest = length - 9;
  for (let i = 8; i > 1; i--) { b[start + i] = rest % 256; rest = Math.floor(rest / 256); }
}

function onlyThese(b: Bytes, parent: { body: number; end: number }, ids: number[]): Element[] {
  return elements(b, parent.body, parent.end).list.filter(x => {
    if (ids.includes(x.id)) return true;
    empty(b, x);
    return false;
  });
}

function cleanElements(b: Bytes): void {
  const top = elements(b, 0, b.length).list;
  const segment = top.find(x => x.id === SEGMENT);
  if (!segment || top.some(x => x.id !== SEGMENT && x.id !== 0x1a45dfa3 && x.id !== 0xec)) throw new Broken();
  let pictures = false;
  for (const part of onlyThese(b, segment, [SEEK, INFO, TRACKS, CUES, CLUSTER])) {
    if (part.id === INFO) {
      for (const x of onlyThese(b, part, [0x2ad7b1, 0x4489, 0x4d80, 0x5741])) if (x.id === 0x4d80 || x.id === 0x5741) b.fill(0, x.body, x.end); // the apps
    }
    if (part.id === TRACKS) {
      for (const entry of onlyThese(b, part, [0xae])) {
        const inside = elements(b, entry.body, entry.end).list;
        const kind = inside.find(x => x.id === 0x83);
        const type = kind && b[kind.end - 1];
        if (type !== 1 && type !== 2) throw new Error('This video has more in it than pictures and sound, and Nostru cannot take it out. Save it again in another app first.');
        pictures ||= type === 1;
        for (const x of inside) if ([0x536e, 0x22b59c, 0x22b59d, 0xbf].includes(x.id)) empty(b, x); // its name and language, and a sum that is no longer right
      }
    }
    if (part.id === CLUSTER) onlyThese(b, part, [0xe7, 0xa3, 0xa0, 0xa7, 0xab]);
    if (part.id === SEEK || part.id === CUES) for (const x of elements(b, part.body, part.end).list) if (x.id === 0xbf) empty(b, x);
  }
  if (!pictures) throw new Error('There are no moving pictures in this file.');
}

// Changes the bytes that it gets. null: this is not a video that Nostru knows.
export function cleanVideo(b: Bytes): CleanVideo | null {
  const type = videoType(b);
  if (!type) return null;
  try {
    if (type === 'video/webm') { cleanElements(b); return { type, hevc: false }; }
    return { type, ...cleanBoxes(b) };
  } catch (e) {
    throw e instanceof RangeError ? new Broken() : e; // it says that it is longer than it is
  }
}
