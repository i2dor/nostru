import { clock } from '../clip/video';

// "12:34" or "1:02:03" in a comment next to a video is a moment of it
const MOMENT = /(?<![\d:.,/])((?:\d{1,2}:[0-5]\d|[0-5]?\d):[0-5]\d)(?![\d:/]|[.,]\d)/;

// The text cut at its moments, each second piece a moment
export const cutAtMoments = (text: string): string[] => text.split(MOMENT);

export const secondsOf = (moment: string): number => moment.split(':').reduce((all, part) => all * 60 + Number(part), 0);

// A comment that starts with the moment, or has it where the cursor is
export const momentText = (seconds: number, before: string): string => `${before && !/\s$/.test(before) ? ' ' : ''}${clock(seconds)} `;

// These two run inside the page, so they can use nothing from outside of them. They take the same video.
// null: no video with a length of its own, or an advertisement before it
export function momentOnPage(): number | null {
  const videos = Array.from(document.querySelectorAll('video')).filter(v => Number.isFinite(v.duration) && v.duration > 0);
  const video = videos.find(v => !v.paused) ?? videos.find(v => v.currentTime > 0) ?? videos[0];
  return video && !document.querySelector('.ad-showing') ? Math.floor(video.currentTime) : null;
}

export function goToMoment(seconds: number): boolean {
  const videos = Array.from(document.querySelectorAll('video')).filter(v => Number.isFinite(v.duration) && v.duration > 0);
  const video = videos.find(v => !v.paused) ?? videos.find(v => v.currentTime > 0) ?? videos[0];
  if (!video || seconds > video.duration || document.querySelector('.ad-showing')) return false;
  video.currentTime = seconds;
  video.scrollIntoView({ block: 'nearest' });
  return true;
}

async function inTab<T>(tabId: number, func: (...args: number[]) => T, args: number[] = []): Promise<T | null> {
  try {
    const [answer] = await chrome.scripting.executeScript({ target: { tabId }, func, args });
    return (answer?.result as T | undefined) ?? null;
  } catch {
    return null; // the page lets nobody in
  }
}

export async function readMoment(tabId: number): Promise<number | null> {
  const at = await inTab(tabId, momentOnPage);
  return typeof at === 'number' && at >= 0 && at < 360_000 ? Math.floor(at) : null;
}

export const showMoment = async (tabId: number, seconds: number): Promise<boolean> => (await inTab(tabId, goToMoment, [seconds])) === true;
