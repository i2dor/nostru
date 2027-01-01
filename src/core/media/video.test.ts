import { describe, expect, it } from 'vitest';
import type { Bytes } from './clean';
import { cleanVideo, videoType } from './video';

type Part = number[];
const words = (s: string): Part => Array.from(s, c => c.charCodeAt(0));
const n32 = (n: number): Part => [(n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255];
const zeros = (n: number): Part => Array<number>(n).fill(0);
const box = (name: string, ...inside: Part[]): Part => { const body = inside.flat(); return [...n32(body.length + 8), ...words(name), ...body]; };
const file = (...parts: Part[]) => new Uint8Array(parts.flat()) as Bytes;
const read = (b: Uint8Array) => String.fromCharCode(...b);

const WHEN = 0x01020304;
const stamps = [...n32(0), ...n32(WHEN), ...n32(WHEN)];
function trackOf(kind: string, entry: string, at: number, size: number, more: Part = []): Part {
  const sample = kind === 'soun' ? [...zeros(8), ...words('qtqtAPPL'), ...zeros(12)] : [...zeros(8), ...zeros(4), ...words('APPL'), ...zeros(26), 12, ...words('iCam Encoder'), ...zeros(23)];
  return box('trak',
    box('tkhd', stamps, n32(1), zeros(64)), box('udta', words('name of the track')),
    box('mdia', box('mdhd', stamps, n32(600), n32(600), [0x48, 0xae, 0, 0]), box('hdlr', zeros(8), words(kind), words('appl'), zeros(8), words('Camera handler\0')),
      box('minf', box(kind === 'soun' ? 'smhd' : 'vmhd', zeros(8)), box('dinf', box('dref', zeros(4), n32(1), box('alis', n32(0), words('/Users/someone')))),
        box('stbl', box('stsd', zeros(4), n32(1), box(entry, sample, more)), box('stsc', zeros(4), n32(1), n32(1), n32(1), n32(1)), box('stsz', zeros(4), n32(0), n32(1), n32(size)), box('stco', zeros(4), n32(1), n32(at))))));
}
const DATA = 'FRAMES+44.4+026.1SOUND';
function phone(pictures = 'avc1'): Bytes {
  const head = box('ftyp', words('qt  '), n32(0), words('qt  '));
  const at = head.length + 8;
  return file(head, box('mdat', words(DATA)),
    box('moov', box('mvhd', stamps, zeros(88)), trackOf('vide', pictures, at, 6), trackOf('soun', 'mp4a', at + 17, 5), trackOf('meta', 'mebx', at + 6, 11),
      box('udta', words('\xa9xyz+44.4268+026.1025/')), box('meta', words('com.apple.quicktime.make'))),
    box('uuid', words('XMP with a name')));
}

describe('a video from a phone', () => {
  it('keeps its pictures, its sound and its length, and loses the rest', () => {
    const b = phone(), before = read(b);
    expect(cleanVideo(b)).toEqual({ type: 'video/quicktime', hevc: false });
    const after = read(b);
    expect(after).toHaveLength(before.length);
    expect(after).toContain(`FRAMES${'\0'.repeat(11)}SOUND`);
    for (const word of ['44.4', 'xyz', 'apple', 'APPL', 'appl', 'iCam', 'Camera', 'someone', 'XMP', 'name', 'meta', 'udta', 'uuid', read(new Uint8Array(n32(WHEN)))]) {
      expect(before, word).toContain(word);
      expect(after, word).not.toContain(word);
    }
    for (const word of ['mvhd', 'vide', 'soun', 'avc1', 'mp4a', 'stco']) expect(after).toContain(word);
    const again = b.slice();
    cleanVideo(again);
    expect(read(again)).toBe(after);
  });

  it('says when not everyone can see it, and when there is nothing to see', () => {
    expect(cleanVideo(phone('hvc1'))?.hevc).toBe(true);
    const sound = file(box('ftyp', words('isom'), n32(0)), box('mdat', words('SOUND')), box('moov', box('mvhd', stamps, zeros(88)), trackOf('soun', 'mp4a', 24, 5)));
    expect(() => cleanVideo(sound)).toThrow('no moving pictures');
  });

  it('is refused when it is damaged', () => {
    const b = phone();
    expect(() => cleanVideo(b.slice(0, b.length - 30) as Bytes)).toThrow('damaged');
    const wrong = phone(); // a picture that lies outside of the data
    wrong.set(n32(5), read(wrong).indexOf('stco') + 12);
    expect(() => cleanVideo(wrong)).toThrow('damaged');
  });
});

const el = (id: number[], ...inside: Part[]): Part => { const body = inside.flat(); return [...id, 0x40 | (body.length >> 8), body.length & 255, ...body]; };
const webm = (...inside: Part[]) => file(el([0x1a, 0x45, 0xdf, 0xa3], el([0x42, 0x82], words('webm'))), [0x18, 0x53, 0x80, 0x67, 0xff], inside.flat());
const INFO = [0x15, 0x49, 0xa9, 0x66], TRACKS = [0x16, 0x54, 0xae, 0x6b], CLUSTER = [0x1f, 0x43, 0xb6, 0x75], TAGS = [0x12, 0x54, 0xc3, 0x67];

describe('a WebM video', () => {
  it('loses its date, its tags and the names, also when it was recorded without a length', () => {
    const b = webm(
      el(INFO, el([0x2a, 0xd7, 0xb1], [15]), el([0x44, 0x61], words('A DATE..')), el([0x4d, 0x80], words('Some app')), el([0x7b, 0xa9], words('A title'))),
      el(TRACKS, el([0xae], el([0xd7], [1]), el([0x83], [1]), el([0x53, 0x6e], words('My camera')))),
      [...CLUSTER, 0xff], el([0xe7], [0]), el([0xa3], words('PICTURE')),
      [...CLUSTER, 0xff], el([0xe7], [1]), el([0xa3], words('ANOTHER')),
      el(TAGS, words('x'.repeat(200))));
    const length = b.length;
    expect(cleanVideo(b)).toEqual({ type: 'video/webm', hevc: false });
    const after = read(b);
    expect(after).toHaveLength(length);
    for (const word of ['PICTURE', 'ANOTHER', 'webm']) expect(after).toContain(word);
    for (const word of ['DATE', 'app', 'title', 'camera', 'xx']) expect(after).not.toContain(word);
    const again = b.slice() as Bytes;
    cleanVideo(again);
    expect(read(again)).toBe(after);
  });

  it('is refused with something else in it', () => {
    expect(() => cleanVideo(webm(el(TRACKS, el([0xae], el([0x83], [0x11])))))).toThrow('more in it than pictures');
  });
});

it('knows videos by what is in them', () => {
  const start = (brand: string) => file(box('ftyp', words(brand), n32(0)));
  expect(videoType(start('isom'))).toBe('video/mp4');
  expect(videoType(start('qt  '))).toBe('video/quicktime');
  for (const brand of ['avif', 'heic', 'M4A ']) expect(videoType(start(brand))).toBeNull();
  expect(videoType(file(words('GIF89a..........')))).toBeNull();
  expect(cleanVideo(file(words('hello, this is text')))).toBeNull();
});
