const YOUTUBE = /^(?:www\.|m\.|music\.)?youtube(?:-nocookie)?\.com$/;
const SHORTEST = 3; // seconds; a video that has hardly started is posted from its beginning

function urlOf(address: string | undefined | null): URL | null {
  try {
    return new URL(address ?? '');
  } catch {
    return null;
  }
}

// One YouTube video has many addresses: short ones, those of a playlist, of a player on another site, those that
// start in the middle. This gives the plain one, or null for anything else.
export function youtubeVideo(address: string | undefined | null): string | null {
  const url = urlOf(address);
  if (!url || !/^https?:$/.test(url.protocol)) return null;
  const id = url.hostname === 'youtu.be'
    ? url.pathname.slice(1)
    : YOUTUBE.test(url.hostname)
      ? url.searchParams.get('v') ?? /^\/(?:shorts|live|embed)\/([^/]+)/.exec(url.pathname)?.[1]
      : null;
  return id && /^[\w-]{6,20}$/.test(id) ? `https://www.youtube.com/watch?v=${id}` : null;
}

const FILE = /\.(?:mp4|webm|mov|m4v|ogv)$/i;
const FOR_A_WHILE = /^(?:x-amz-.+|x-goog-.+|expires?|exp|e|sig|signature|token|hdnts|hdnea|policy|key-pair-id|st)$/i;

// The address of a video that is one file, which Nostr apps can play. Streams have none, and an address that is made
// for one visitor stops working soon.
export function videoFile(address: string | undefined): string | null {
  const url = urlOf(address);
  if (!url || url.protocol !== 'https:' || url.username || url.password || !FILE.test(url.pathname)) return null;
  if ([...url.searchParams.keys()].some(name => FOR_A_WHILE.test(name))) return null;
  url.hash = '';
  return url.href;
}

export interface Seen {
  time: number; // seconds, 0 when it is not known
  title: string;
  post: string; // the address of the post that the video is in, on sites that show many
}

// Runs inside the page, so it can use nothing from outside of it
export function videoOnPage(address: string): Seen {
  const videos = Array.from(document.querySelectorAll('video'));
  const video = videos.find(v => address && (v.currentSrc === address || v.src === address)) ?? videos.find(v => !v.paused) ?? videos[0];
  // Live, or an advertisement: the time says nothing about the video
  const known = !!video && Number.isFinite(video.duration) && !document.querySelector('.ad-showing');
  const stamp = video?.closest('article')?.querySelector('a[href] time');
  const post = stamp?.closest<HTMLAnchorElement>('a[href]')?.href ?? '';
  const named = document.querySelector<HTMLElement>('.ytp-title-link, .ytp-title-text')?.innerText ?? ''; // in a player on another site
  return { time: known ? Math.floor(video.currentTime) : 0, title: named.trim() || document.title, post };
}

export function tidySeen(found: unknown): Seen {
  const { time, title, post } = (found ?? {}) as Partial<Record<keyof Seen, unknown>>;
  return {
    time: typeof time === 'number' && time >= SHORTEST && time < 360_000 ? Math.floor(time) : 0,
    title: typeof title === 'string' ? title.slice(0, 1000) : '',
    post: typeof post === 'string' ? post : '',
  };
}

export function videoTitle(title: string | undefined): string {
  const plain = (title ?? '').replace(/\s+/g, ' ').trim().replace(/^\(\d+\+?\) /, '').replace(/ ?- YouTube(?: Music)?$/, '');
  return plain === 'YouTube' ? '' : plain;
}

// Runs inside a page with a list of videos, so it can use nothing from outside of it. Gives the title of the one that
// has this ID. Links to it also hold its length and the word "Shorts" alone, which are not titles.
export function titleInList(id: string): Seen {
  let title = '';
  for (const link of Array.from(document.querySelectorAll<HTMLAnchorElement>('a[href]'))) {
    if (!link.href.includes(id)) continue;
    title = [link.title, link.querySelector('[title]')?.getAttribute('title'), link.innerText]
      .map(words => (words ?? '').trim().split('\n')[0]).find(words => /\p{L}/u.test(words) && words !== 'Shorts' && !/^[\d:.\s]+$/.test(words)) ?? '';
    if (title) break;
  }
  return { time: 0, title, post: '' };
}

export const youtubeId = (address: string | undefined | null) => youtubeVideo(address)?.split('v=')[1] ?? null;

// The second at which a link starts the video: t=95, t=95s, t=1m35s, start=95
export function startOf(address: string): number {
  const url = urlOf(address);
  const written = url?.searchParams.get('t') ?? url?.searchParams.get('start') ?? '';
  if (/^\d+$/.test(written)) return Number(written);
  const parts = /^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s)?$/.exec(written);
  return parts ? Number(parts[1] ?? 0) * 3600 + Number(parts[2] ?? 0) * 60 + Number(parts[3] ?? 0) : 0;
}

// YouTube's way to say where a video starts
export const startingAt = (video: string, seconds: number) => `${video}&t=${seconds}s`;

export function clock(seconds: number): string {
  const [h, m, s] = [Math.floor(seconds / 3600), Math.floor(seconds / 60) % 60, seconds % 60];
  return h ? `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}` : `${m}:${String(s).padStart(2, '0')}`;
}
