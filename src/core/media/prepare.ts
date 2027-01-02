import type { VideoType } from './video';
import type { SoundType } from './voice';
import { cleanMoving, hidesSomething, moves, pictureType, sizeOfMoving, type Bytes, type PictureType } from './clean';

export const MAX_SIDE = 2560;
const MAX_FILE = 60 * 1024 * 1024;
const MAX_UPLOAD = 20 * 1024 * 1024; // what free servers take
const HEAVY_PNG = 4 * 1024 * 1024;

export interface Picture {
  bytes: Bytes;
  type: PictureType | VideoType | SoundType;
  width: number;
  height: number;
  hash: string; // SHA-256, the name of the file on every Blossom server
  seconds?: number; // of a video or a voice
  waveform?: number[]; // of a voice, see shape.ts
}

export function fit(width: number, height: number, side = MAX_SIDE): { width: number; height: number } {
  const scale = Math.min(1, side / Math.max(width, height));
  return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) };
}

export const megabytes = (size: number) => Math.round(size / 1024 / 1024);

export async function sha256(bytes: Bytes): Promise<string> {
  return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', bytes)), x => x.toString(16).padStart(2, '0')).join('');
}

type Made = Omit<Picture, 'hash' | 'type'> & { type: PictureType };

async function draw(file: Blob, type: PictureType): Promise<Made> {
  let image: ImageBitmap;
  try {
    image = await createImageBitmap(file); // turned the right way up, as the camera noted
  } catch {
    throw new Error(type === 'image/heic'
      ? 'Chrome cannot open HEIC pictures. Save it as JPEG first.'
      : 'This picture cannot be opened.');
  }
  const { width, height } = fit(image.width, image.height);
  const canvas = new OffscreenCanvas(width, height);
  const pen = canvas.getContext('2d');
  if (!pen) throw new Error('This picture cannot be opened.');
  pen.imageSmoothingQuality = 'high';
  pen.drawImage(image, 0, 0, width, height);
  image.close();
  const wanted = type === 'image/png' || type === 'image/webp' ? type : 'image/jpeg';
  let blob = await canvas.convertToBlob({ type: wanted, quality: 0.9 });
  if (wanted === 'image/png' && blob.size > HEAVY_PNG) blob = await canvas.convertToBlob({ type: 'image/webp', quality: 0.9 });
  const bytes = new Uint8Array(await blob.arrayBuffer());
  const made = pictureType(bytes);
  if (!made) throw new Error('This picture cannot be opened.');
  return { bytes, type: made, width, height };
}

// Makes a picture ready for everyone's eyes: nothing in the file but the picture
export async function preparePicture(file: Blob): Promise<Picture> {
  if (file.type.startsWith('video/')) throw new Error('This is a video. Only pictures fit here.');
  if (file.size > MAX_FILE) throw new Error(`This file has ${megabytes(file.size)} MB. Nostru takes pictures of up to ${megabytes(MAX_FILE)} MB.`);
  const bytes = new Uint8Array(await file.arrayBuffer());
  const type = pictureType(bytes);
  if (!type) throw new Error('This is not a picture that Nostru knows. Use JPEG, PNG, WebP or GIF.');
  let made: Made;
  if (moves(bytes, type)) {
    const clean = cleanMoving(bytes, type);
    made = { bytes: clean, type, ...sizeOfMoving(clean, type) };
  } else {
    made = await draw(file, type);
  }
  if (hidesSomething(made.bytes, made.type)) throw new Error('Nostru could not take the hidden details out of this picture, so it will not post it.');
  if (made.bytes.length > MAX_UPLOAD) throw new Error(`This picture has ${megabytes(made.bytes.length)} MB. Free servers take up to ${megabytes(MAX_UPLOAD)} MB.`);
  return { ...made, hash: await sha256(made.bytes) };
}
