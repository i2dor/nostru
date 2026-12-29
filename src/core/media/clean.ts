// Pictures carry more than pixels: where and when they were taken, with which camera, by whom. Most are drawn again
// (see prepare.ts), which leaves only pixels. A moving picture would stop moving that way, so its file is taken
// apart here, and only the parts that are needed to show it are kept.

export type Bytes = Uint8Array<ArrayBuffer>;
export type PictureType = 'image/jpeg' | 'image/png' | 'image/gif' | 'image/webp' | 'image/avif' | 'image/heic';

const text = (b: Bytes, at: number, length: number) => String.fromCharCode(...b.subarray(at, at + length));
const view = (b: Bytes) => new DataView(b.buffer, b.byteOffset, b.byteLength);

// By the content of the file. Its name and the type that the browser gives can be wrong.
export function pictureType(b: Bytes): PictureType | null {
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'image/jpeg';
  if (text(b, 0, 8) === '\x89PNG\r\n\x1a\n') return 'image/png';
  if (/^GIF8[79]a$/.test(text(b, 0, 6))) return 'image/gif';
  if (text(b, 0, 4) === 'RIFF' && text(b, 8, 4) === 'WEBP') return 'image/webp';
  if (text(b, 4, 4) === 'ftyp') {
    const brand = text(b, 8, 4);
    if (/^avi[fs]$/.test(brand)) return 'image/avif';
    if (/^(?:hei[cxms]|hev[cxms]|mif1|msf1)$/.test(brand)) return 'image/heic';
  }
  return null;
}

interface Part { name: string; start: number; end: number }

class Broken extends Error {
  constructor() { super('This picture is damaged.'); }
}

function pngParts(b: Bytes): Part[] {
  const parts: Part[] = [];
  for (let i = 8; i < b.length;) {
    if (i + 12 > b.length) throw new Broken();
    const end = i + 12 + view(b).getUint32(i);
    if (end > b.length) throw new Broken();
    const name = text(b, i + 4, 4);
    parts.push({ name, start: i, end });
    if (name === 'IEND') return parts; // whatever follows is not part of the picture
    i = end;
  }
  throw new Broken();
}

function webpParts(b: Bytes): Part[] {
  const parts: Part[] = [];
  const last = Math.min(b.length, 8 + view(b).getUint32(4, true));
  for (let i = 12; i + 8 <= last;) {
    const size = view(b).getUint32(i + 4, true);
    const end = Math.min(i + 8 + size + (size % 2), b.length);
    if (i + 8 + size > b.length) throw new Broken();
    parts.push({ name: text(b, i, 4), start: i, end });
    i = end;
  }
  return parts;
}

const PNG_NEEDED = new Set(['IHDR', 'PLTE', 'tRNS', 'IDAT', 'IEND', 'gAMA', 'cHRM', 'sRGB', 'cICP', 'sBIT', 'bKGD', 'pHYs', 'acTL', 'fcTL', 'fdAT']);
const WEBP_NEEDED = new Set(['VP8X', 'VP8 ', 'VP8L', 'ALPH', 'ANIM', 'ANMF']);

function join(pieces: Bytes[]): Bytes {
  const out = new Uint8Array(pieces.reduce((sum, p) => sum + p.length, 0));
  let at = 0;
  for (const piece of pieces) { out.set(piece, at); at += piece.length; }
  return out;
}

const pick = (b: Bytes, parts: Part[], needed: Set<string>) => parts.filter(p => needed.has(p.name)).map(p => b.subarray(p.start, p.end));

export function moves(b: Bytes, type: PictureType): boolean {
  if (type === 'image/gif') return true; // a still one is kept as it is too
  if (type === 'image/webp') return webpParts(b).some(p => p.name === 'ANIM');
  if (type === 'image/png') return pngParts(b).some(p => p.name === 'acTL');
  return false;
}

function cleanGif(b: Bytes): Bytes {
  const pieces: Bytes[] = [];
  const colors = (flags: number) => (flags & 0x80 ? 3 * 2 ** ((flags & 7) + 1) : 0);
  const afterBlocks = (from: number) => {
    let i = from;
    while (b[i] !== 0) {
      if (i >= b.length) throw new Broken();
      i += 1 + b[i];
    }
    return i + 1;
  };
  let i = 13 + colors(b[10]);
  pieces.push(b.subarray(0, i));
  while (i < b.length) {
    if (b[i] === 0x3b) { pieces.push(b.subarray(i, i + 1)); return join(pieces); }
    if (b[i] === 0x2c) {
      const end = afterBlocks(i + 10 + colors(b[i + 9]) + 1);
      pieces.push(b.subarray(i, end));
      i = end;
    } else if (b[i] === 0x21) {
      const end = afterBlocks(i + 2);
      // How long each picture shows, and how often it all repeats. Comments and notes of programs go.
      const repeat = b[i + 1] === 0xff && /^(?:NETSCAPE2\.0|ANIMEXTS1\.0)$/.test(text(b, i + 3, 11));
      if (b[i + 1] === 0xf9 || repeat) pieces.push(b.subarray(i, end));
      i = end;
    } else throw new Broken();
  }
  throw new Broken();
}

function cleanWebp(b: Bytes): Bytes {
  const out = join([b.subarray(0, 12), ...pick(b, webpParts(b), WEBP_NEEDED)]);
  view(out).setUint32(4, out.length - 8, true);
  if (text(out, 12, 4) === 'VP8X') out[20] &= 0x12; // only "moves" and "has see-through parts" are still true
  return out;
}

export function cleanMoving(b: Bytes, type: PictureType): Bytes {
  if (type === 'image/gif') return cleanGif(b);
  if (type === 'image/webp') return cleanWebp(b);
  return join([b.subarray(0, 8), ...pick(b, pngParts(b), PNG_NEEDED)]);
}

export function sizeOfMoving(b: Bytes, type: PictureType): { width: number; height: number } {
  if (type === 'image/gif') return { width: view(b).getUint16(6, true), height: view(b).getUint16(8, true) };
  if (type === 'image/png') return { width: view(b).getUint32(16), height: view(b).getUint32(20) };
  const three = (at: number) => b[at] + b[at + 1] * 256 + b[at + 2] * 65536 + 1;
  return { width: three(24), height: three(27) };
}

function jpegHides(b: Bytes): boolean {
  for (let i = 2; i + 4 <= b.length;) {
    if (b[i] !== 0xff) return true; // not what an encoder writes
    const mark = b[i + 1];
    if (mark === 0xda) return false; // the picture itself starts
    const plainApp = mark === 0xe0 || mark === 0xee || (mark === 0xe2 && text(b, i + 4, 11) === 'ICC_PROFILE');
    if (mark === 0xfe || (mark >= 0xe0 && mark <= 0xef && !plainApp)) return true;
    i += 2 + view(b).getUint16(i + 2);
  }
  return true;
}

// The last look before a picture leaves the device. Whatever is not needed to show it counts as hidden.
export function hidesSomething(b: Bytes, type: PictureType): boolean {
  if (type === 'image/jpeg') return jpegHides(b);
  if (type === 'image/png') {
    const parts = pngParts(b);
    return parts.some(p => !PNG_NEEDED.has(p.name) && p.name !== 'iCCP') || parts[parts.length - 1].end !== b.length;
  }
  if (type === 'image/webp') return webpParts(b).some(p => !WEBP_NEEDED.has(p.name) && p.name !== 'ICCP');
  if (type === 'image/gif') return cleanGif(b).length !== b.length;
  return true;
}
