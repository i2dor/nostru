import { describe, it, expect, vi, afterEach } from 'vitest';
import { MAX_SIDE, fit, preparePicture } from './prepare';

const file = (bytes: number[], type = '') => new Blob([new Uint8Array(bytes)], { type });
const JPEG = [0xff, 0xd8, 0xff, 0xe1, 0, 8, 0x45, 0x78, 0x69, 0x66, 0, 0];
const drawn = (...parts: number[]) => [0xff, 0xd8, ...parts, 0xff, 0xda, 0, 2, 1, 0xff, 0xd9];

function browser(output: number[], size = { width: 6000, height: 3000 }) {
  const drawImage = vi.fn();
  vi.stubGlobal('createImageBitmap', vi.fn(async () => ({ ...size, close: vi.fn() })));
  vi.stubGlobal('OffscreenCanvas', class {
    getContext() { return { drawImage }; }
    async convertToBlob({ type }: { type: string }) { return file(output, type); }
  });
  return drawImage;
}

afterEach(() => { vi.unstubAllGlobals(); });

describe('fit', () => {
  it('makes large pictures smaller and leaves the others', () => {
    expect(fit(6000, 3000)).toEqual({ width: MAX_SIDE, height: MAX_SIDE / 2 });
    expect(fit(300, 200)).toEqual({ width: 300, height: 200 });
    expect(fit(100_000, 1)).toEqual({ width: MAX_SIDE, height: 1 });
  });
});

describe('preparePicture', () => {
  it('draws the picture again and names it by its hash', async () => {
    const drawImage = browser(drawn(0xff, 0xe0, 0, 2));
    const made = await preparePicture(file(JPEG, 'image/jpeg'));
    expect(drawImage).toHaveBeenCalledWith(expect.anything(), 0, 0, 2560, 1280);
    expect(made).toMatchObject({ type: 'image/jpeg', width: 2560, height: 1280 });
    expect(made.hash).toMatch(/^[0-9a-f]{64}$/);
  });

  it('refuses to go on when hidden details are still there', async () => {
    browser(JPEG);
    await expect(preparePicture(file(JPEG))).rejects.toThrow('hidden details');
  });

  it('says what is wrong with other files', async () => {
    await expect(preparePicture(file([1, 2, 3], 'video/mp4'))).rejects.toThrow('Only pictures fit here');
    await expect(preparePicture(file([1, 2, 3], 'image/svg+xml'))).rejects.toThrow('not a picture that Nostru knows');
    vi.stubGlobal('createImageBitmap', vi.fn(async () => { throw new Error('no'); }));
    await expect(preparePicture(file([0, 0, 0, 24, ...Array.from('ftypheic', c => c.charCodeAt(0))]))).rejects.toThrow('HEIC');
    await expect(preparePicture(file(JPEG))).rejects.toThrow('cannot be opened');
  });
});
