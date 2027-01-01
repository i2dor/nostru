import { cleanVideo, videoType } from './video';
import type { Bytes } from './clean';
import { fit, megabytes, sha256, type Picture } from './prepare';

export const MAX_VIDEO = 100 * 1024 * 1024;
const LONGEST_LOOK_MS = 15_000;
const POSTER_SIDE = 1280;

export const isVideo = (type: string) => type.startsWith('video/');

// An address for it on this computer. Chrome plays what a phone calls QuickTime, but knows it by the other name only.
export const addressOf = ({ bytes, type }: { bytes: Bytes; type: string }) => URL.createObjectURL(new Blob([bytes], { type: type === 'video/quicktime' ? 'video/mp4' : type }));

// Opens the file the way that readers will, out of sight
async function open<T>(bytes: Bytes, type: string, look: (video: HTMLVideoElement) => Promise<T>): Promise<T> {
  const video = document.createElement('video');
  const url = addressOf({ bytes, type });
  video.muted = true;
  video.playsInline = true;
  video.preload = 'auto';
  try {
    await happens(video, 'loadeddata', () => { video.src = url; });
    return await look(video);
  } finally {
    video.removeAttribute('src');
    video.load();
    URL.revokeObjectURL(url);
  }
}

function happens(video: HTMLVideoElement, event: string, begin: () => void): Promise<void> {
  return new Promise((resolve, reject) => {
    const stop = setTimeout(() => reject(new Error('too slow')), LONGEST_LOOK_MS);
    video.addEventListener(event, () => { clearTimeout(stop); resolve(); }, { once: true });
    video.addEventListener('error', () => { clearTimeout(stop); reject(new Error('cannot play')); }, { once: true });
    begin();
  });
}

// Makes a video ready for everyone's eyes: nothing in the file but the picture and the sound
export async function prepareVideo(file: Blob): Promise<{ picture: Picture; hint?: string }> {
  if (file.size > MAX_VIDEO) throw new Error(`This video has ${megabytes(file.size)} MB. Nostru takes up to ${megabytes(MAX_VIDEO)} MB. On a Mac, open it in QuickTime Player and choose File, Export As, 720p.`);
  const bytes = new Uint8Array(await file.arrayBuffer());
  const clean = cleanVideo(bytes);
  if (!clean) throw new Error('This is not a video that Nostru knows. Use MP4, MOV or WebM.');
  const seen = await open(bytes, clean.type, async video => ({ width: video.videoWidth, height: video.videoHeight, seconds: video.duration }))
    .catch(() => null);
  if (!seen?.width || !seen.height) throw new Error('Chrome cannot play this video, so most people could not either. Save it as MP4 with H.264 first. On a Mac, open it in QuickTime Player and choose File, Export As, 720p.');
  const { width, height } = seen;
  return {
    picture: { bytes, type: clean.type, width, height, hash: await sha256(bytes), ...(Number.isFinite(seen.seconds) ? { seconds: seen.seconds } : {}) },
    ...(clean.hevc ? { hint: 'This video is in HEVC, which some browsers and phones do not show. On an iPhone, Settings, Camera, Formats, Most Compatible makes the next ones work for everyone.' } : {}),
  };
}

// What shows before someone plays it. null when it does not work, since the video is fine without.
export async function posterOf({ bytes, type }: Picture): Promise<Picture | null> {
  try {
    return await open(bytes, type, async video => {
      const at = Math.min(1, (Number.isFinite(video.duration) ? video.duration : 0) / 3); // the very first picture is often black
      if (at > 0) await happens(video, 'seeked', () => { video.currentTime = at; });
      const { width, height } = fit(video.videoWidth, video.videoHeight, POSTER_SIDE);
      const canvas = new OffscreenCanvas(width, height);
      canvas.getContext('2d')!.drawImage(video, 0, 0, width, height);
      const picture = new Uint8Array(await (await canvas.convertToBlob({ type: 'image/jpeg', quality: 0.85 })).arrayBuffer());
      return { bytes: picture, type: 'image/jpeg' as const, width, height, hash: await sha256(picture) };
    });
  } catch {
    return null;
  }
}

// By the name that the browser gives, or else by what is in the file
export async function looksLikeVideo(file: Blob): Promise<boolean> {
  return isVideo(file.type) || videoType(new Uint8Array(await file.slice(0, 80).arrayBuffer())) !== null;
}
