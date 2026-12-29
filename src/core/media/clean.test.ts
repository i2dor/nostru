import { describe, it, expect } from 'vitest';
import { cleanMoving, hidesSomething, moves, pictureType, sizeOfMoving, type Bytes } from './clean';

const letters = (s: string) => Array.from(s, c => c.charCodeAt(0));
const bytes = (...parts: (number[] | string)[]): Bytes => new Uint8Array(parts.flatMap(p => (typeof p === 'string' ? letters(p) : p)));
const holds = (b: Bytes, s: string) => String.fromCharCode(...b).includes(s);
const be32 = (n: number) => [n >>> 24, (n >>> 16) & 255, (n >>> 8) & 255, n & 255];
const le32 = (n: number) => be32(n).reverse();

const pngPart = (name: string, data: number[]) => [...be32(data.length), ...letters(name), ...data, 0, 0, 0, 0];
const PNG_START = [0x89, ...letters('PNG'), 13, 10, 26, 10];
const IHDR = pngPart('IHDR', [...be32(300), ...be32(200), 8, 6, 0, 0, 0]);
const png = (...parts: number[][]) => bytes(PNG_START, IHDR, ...parts, pngPart('IDAT', [1, 2, 3]), pngPart('IEND', []));

const webpPart = (name: string, data: number[]) => [...letters(name), ...le32(data.length), ...data, ...(data.length % 2 ? [0] : [])];
const webp = (...parts: number[][]) => { const body = parts.flat(); return bytes('RIFF', le32(body.length + 4), 'WEBP', body); };
const canvasPart = (flags: number) => webpPart('VP8X', [flags, 0, 0, 0, 0x2b, 1, 0, 0xc7, 0, 0]); // 300 x 200

const jpegPart = (mark: number, data: string) => [0xff, mark, 0, data.length + 2, ...letters(data)];
const jpeg = (...parts: number[][]) => bytes([0xff, 0xd8], ...parts, jpegPart(0xdb, 'table'), jpegPart(0xda, 'x'), [1, 2, 3, 0xff, 0xd9]);

const frame = [0x2c, 0, 0, 0, 0, 1, 0, 1, 0, 0, 2, 2, 0x44, 1, 0];
const gif = (...parts: (number[] | string)[]) => bytes('GIF89a', [44, 1, 200, 0, 0x80, 0, 0], [0, 0, 0, 255, 255, 255], ...parts, [0x3b]);
const LOOP = [0x21, 0xff, 11, ...letters('NETSCAPE2.0'), 3, 1, 0, 0, 0];
const XMP = [0x21, 0xff, 11, ...letters('XMP DataXMP'), 6, ...letters('SECRET'), 0];
const COMMENT = [0x21, 0xfe, 6, ...letters('SECRET'), 0];
const DELAY = [0x21, 0xf9, 4, 0, 10, 0, 0, 0];

describe('pictureType', () => {
  it('goes by the content of the file', () => {
    expect(pictureType(jpeg())).toBe('image/jpeg');
    expect(pictureType(png())).toBe('image/png');
    expect(pictureType(gif(frame))).toBe('image/gif');
    expect(pictureType(webp(canvasPart(0)))).toBe('image/webp');
    expect(pictureType(bytes([0, 0, 0, 24], 'ftypheic'))).toBe('image/heic');
    expect(pictureType(bytes([0, 0, 0, 24], 'ftypavif'))).toBe('image/avif');
    for (const other of ['<svg xmlns="http://www.w3.org/2000/svg">', '%PDF-1.7', '', '\0\0\0\x18ftypisom']) expect(pictureType(bytes(other))).toBeNull();
  });
});

describe('moving pictures', () => {
  it('knows them from still ones', () => {
    expect(moves(gif(frame), 'image/gif')).toBe(true);
    expect(moves(png(), 'image/png')).toBe(false);
    expect(moves(png(pngPart('acTL', [0, 0, 0, 2, 0, 0, 0, 0])), 'image/png')).toBe(true);
    expect(moves(webp(canvasPart(0), webpPart('VP8 ', [1])), 'image/webp')).toBe(false);
    expect(moves(webp(canvasPart(2), webpPart('ANIM', [0, 0, 0, 0, 0, 0])), 'image/webp')).toBe(true);
    expect(moves(jpeg(), 'image/jpeg')).toBe(false);
  });

  it('GIF: keeps the frames, their time and the repeating, drops comments, notes and what follows the end', () => {
    const dirty = bytes([...gif(COMMENT, LOOP, DELAY, frame, XMP, DELAY, frame)], 'SECRET');
    expect(hidesSomething(dirty, 'image/gif')).toBe(true);
    const clean = cleanMoving(dirty, 'image/gif');
    expect(clean).toEqual(gif(LOOP, DELAY, frame, DELAY, frame));
    expect(hidesSomething(clean, 'image/gif')).toBe(false);
    expect(sizeOfMoving(clean, 'image/gif')).toEqual({ width: 300, height: 200 });
  });

  it('WebP: drops EXIF and XMP, and the marks that say they are there', () => {
    const anim = webpPart('ANIM', [0, 0, 0, 0, 0, 0]);
    const shown = webpPart('ANMF', [9, 9, 9]);
    const dirty = webp(canvasPart(0x1e | 0x20), webpPart('ICCP', [1, 2]), anim, shown, webpPart('EXIF', letters('SECRET')), webpPart('XMP ', letters('SECRET')));
    expect(hidesSomething(dirty, 'image/webp')).toBe(true);
    const clean = cleanMoving(dirty, 'image/webp');
    expect(clean).toEqual(webp(canvasPart(0x12), anim, shown));
    expect(hidesSomething(clean, 'image/webp')).toBe(false);
    expect(sizeOfMoving(clean, 'image/webp')).toEqual({ width: 300, height: 200 });
  });

  it('PNG: drops texts, EXIF and what follows the end', () => {
    const acTL = pngPart('acTL', [0, 0, 0, 2, 0, 0, 0, 0]);
    const dirty = bytes([...png(acTL, pngPart('tEXt', letters('SECRET')), pngPart('eXIf', letters('SECRET')))], 'SECRET');
    expect(hidesSomething(dirty, 'image/png')).toBe(true);
    const clean = cleanMoving(dirty, 'image/png');
    expect(clean).toEqual(png(acTL));
    expect(holds(clean, 'SECRET')).toBe(false);
    expect(sizeOfMoving(clean, 'image/png')).toEqual({ width: 300, height: 200 });
  });

  it('refuses a damaged file in place of guessing', () => {
    expect(() => cleanMoving(gif(frame).slice(0, 25), 'image/gif')).toThrow('damaged');
    expect(() => cleanMoving(gif([0x99]), 'image/gif')).toThrow('damaged');
    expect(() => moves(png().slice(0, 40), 'image/png')).toThrow('damaged');
    expect(() => moves(bytes(PNG_START, be32(0xffffffff), 'IDAT', [1, 2, 3, 4]), 'image/png')).toThrow('damaged');
  });
});

describe('hidesSomething', () => {
  it('JPEG: only the picture and its colors may be there', () => {
    expect(hidesSomething(jpeg(jpegPart(0xe0, 'JFIF\0')), 'image/jpeg')).toBe(false);
    expect(hidesSomething(jpeg(jpegPart(0xe2, 'ICC_PROFILE\0')), 'image/jpeg')).toBe(false);
    for (const part of [jpegPart(0xe1, 'Exif\0\0SECRET'), jpegPart(0xed, 'Photoshop'), jpegPart(0xfe, 'a comment'), jpegPart(0xe2, 'MPF\0')]) {
      expect(hidesSomething(jpeg(jpegPart(0xe0, 'JFIF\0'), part), 'image/jpeg')).toBe(true);
    }
    expect(hidesSomething(bytes([0xff, 0xd8, 0xff]), 'image/jpeg')).toBe(true);
  });

  it('counts a kind that it cannot look into as hiding something', () => {
    expect(hidesSomething(bytes('x'), 'image/avif')).toBe(true);
  });
});
