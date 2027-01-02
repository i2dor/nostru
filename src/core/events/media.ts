import { isPublicHost } from '../relays/safe';
import { namesFile } from './files';

// Pictures (NIP-68) and videos (NIP-71) are posts of their own kind. The files are named in "imeta" tags (NIP-92),
// which ordinary notes may carry too.
export const PICTURE_KIND = 20;
export const VIDEO_KINDS = [21, 22, 34235, 34236];
export const MEDIA_KINDS = [PICTURE_KIND, ...VIDEO_KINDS];

// What the feed can show. A repost of anything else is left out.
export const SHOWN_KINDS = [1, 1068, 9802, 30023, ...MEDIA_KINDS];

export interface MediaFile {
  type: 'image' | 'video';
  urls: string[]; // the same file on several servers, or smaller and larger versions of one video, the best first
  poster?: string;
  alt?: string;
  width?: number;
  height?: number;
}

export interface MediaPostData {
  title: string;
  files: MediaFile[];
  link?: string; // a file that Chrome cannot show here
}

type Post = { kind?: number; content: string; tags: string[][] };
type Meta = { url: string; fallback: string[]; mime: string; images: string[]; alt?: string; width?: number; height?: number };

const STREAM_FILE = /\.m3u8(?:[?#]|$)/i;
const VIDEO_FILE = /\.(?:mp4|webm|mov|m4v|ogv)(?:[?#]|$)/i;
const COMFORTABLE = 1280 * 720;
const MAX_SIDE = 20_000;
const MAX_FILES = 30;
const MAX_COPIES = 5; // other servers with the same file

export function isMediaKind(kind: number | undefined): boolean {
  return MEDIA_KINDS.includes(kind ?? 1);
}

// Plain http would show the file, and who looks at it, to everyone on the way. And no post leads into the user's own network.
export function safeUrl(value: string | undefined): string | null {
  try {
    const url = new URL(value ?? '');
    return url.protocol === 'https:' && !url.username && !url.password && isPublicHost(url.hostname) ? url.href : null;
  } catch {
    return null;
  }
}

function sizeOf(dim: string | undefined): { width?: number; height?: number } {
  const [, w, h] = /^(\d{1,5})x(\d{1,5})$/.exec(dim ?? '') ?? [];
  const width = Number(w), height = Number(h);
  return width > 0 && height > 0 && width <= MAX_SIDE && height <= MAX_SIDE ? { width, height } : {};
}

function metaOf(tag: string[]): Meta | null {
  const all = (key: string) => tag.slice(1).filter(s => s.startsWith(`${key} `)).map(s => s.slice(key.length + 1).trim());
  const url = safeUrl(all('url')[0]);
  if (!url) return null;
  const safe = (values: string[]) => values.slice(0, MAX_COPIES).flatMap(v => safeUrl(v) ?? []);
  return {
    url,
    fallback: safe(all('fallback')),
    mime: (all('m')[0] ?? '').toLowerCase(),
    images: safe([...all('image'), ...all('thumb')]),
    alt: all('alt')[0] || undefined,
    ...sizeOf(all('dim')[0]),
  };
}

function metas(tags: string[][]): Meta[] {
  return tags.filter(t => t[0] === 'imeta').slice(0, MAX_FILES).flatMap(t => metaOf(t) ?? []);
}

const unique = (values: string[]) => [...new Set(values)];

// Large enough to look good, small enough to start fast: up to 720p, then the larger ones, then those of unknown size
function byComfort(a: Meta, b: Meta): number {
  const rank = (m: Meta) => {
    const pixels = (m.width ?? 0) * (m.height ?? 0);
    if (pixels === 0) return Infinity;
    return pixels <= COMFORTABLE ? COMFORTABLE - pixels : pixels;
  };
  const x = rank(a), y = rank(b);
  return x === y ? 0 : x - y;
}

function pictureFile(m: Meta): MediaFile {
  return { type: 'image', urls: unique([m.url, ...m.fallback]), alt: m.alt, width: m.width, height: m.height };
}

function isStream(m: Meta): boolean {
  return STREAM_FILE.test(m.url) || m.mime.includes('mpegurl');
}

// null for a post that is not a picture or a video
export function mediaOf(post: Post): MediaPostData | null {
  if (!isMediaKind(post.kind)) return null;
  const first = (name: string) => post.tags.find(t => t[0] === name)?.[1];
  const title = (first('title') ?? '').trim();
  const found = metas(post.tags);

  if (post.kind === PICTURE_KIND) {
    return { title, files: found.filter(m => !m.mime || m.mime.startsWith('image/')).map(pictureFile) };
  }

  // Older video posts name the file in a tag of its own
  if (found.length === 0) {
    const url = safeUrl(first('url'));
    if (url) found.push({ url, fallback: [], mime: (first('m') ?? '').toLowerCase(), images: [], ...sizeOf(first('dim')) });
  }
  // The tags of one post are versions of the same video. A sound track on its own is not one of them.
  const versions = found.filter(m => !m.mime.startsWith('audio/') && !m.mime.startsWith('image/'));
  const playable = versions.filter(m => !isStream(m)).sort(byComfort);
  if (playable.length === 0) return { title, files: [], link: versions[0]?.url };
  const [best] = playable;
  return {
    title,
    files: [{
      type: 'video',
      urls: unique(playable.flatMap(m => [m.url, ...m.fallback])),
      poster: found.flatMap(m => m.images)[0] ?? safeUrl(first('image') ?? first('thumb')) ?? undefined,
      alt: best.alt ?? first('alt'),
      width: best.width,
      height: best.height,
    }],
  };
}

// The description, without the addresses of files that are shown anyway
export function captionOf(post: Post, media: MediaPostData): string {
  const shown = new Set(media.files.flatMap(f => f.urls));
  return post.content.split(/(\s+)/).filter(word => !/^https:/i.test(word) || !shown.has(safeUrl(word) ?? '')).join('').trim();
}

// For links in ordinary notes: what the author says about each file. Keys are the addresses as written in the note.
export function linkedFiles(tags: string[][]): Map<string, MediaFile> {
  const out = new Map<string, MediaFile>();
  for (const tag of tags) {
    if (tag[0] !== 'imeta') continue;
    const m = metaOf(tag);
    const written = tag.find(s => s.startsWith('url '))?.slice(4).trim();
    if (!m || !written) continue;
    if (m.mime.startsWith('image/')) out.set(written, pictureFile(m));
    else if (m.mime.startsWith('video/') || (!m.mime && VIDEO_FILE.test(m.url))) {
      out.set(written, { ...pictureFile(m), type: 'video', poster: m.images[0] });
    }
  }
  return out;
}

// Whether a post is worth a place among pictures and videos: a media post, or a note with such a file in it
export function hasMedia(post: Post): boolean {
  const media = mediaOf(post);
  if (media) return media.files.length > 0;
  return post.kind === 1 && (namesFile(post.content) || linkedFiles(post.tags).size > 0);
}

// Hashtags by which people mark such posts themselves, when their app has no better way
const SENSITIVE_TAGS = ['nsfw', 'nsfl', 'porn', 'porno', 'hentai', 'xxx', 'nudes', 'nudity', 'onlyfans', 'boobs'];
const SENSITIVE_TEXT = new RegExp(`(?:^|\\s)#(${SENSITIVE_TAGS.join('|')})(?![\\p{L}\\p{N}_])`, 'iu');

// Whether the author marked a post as sensitive: with a content warning (NIP-36), a label (NIP-32) or a hashtag
export function warningOf(tags: string[][], content = ''): { reason: string } | null {
  const tag = tags.find(t => t[0] === 'content-warning');
  if (tag) return { reason: tag[1] ?? '' };
  const label = tags.find(t => t[0] === 'l' && t[2] === 'content-warning');
  if (label) return { reason: label[1] ?? '' };
  const hashtag = tags.find(t => t[0] === 't' && SENSITIVE_TAGS.includes((t[1] ?? '').replace(/^#/, '').toLowerCase()))?.[1]
    ?? SENSITIVE_TEXT.exec(content)?.[1];
  return hashtag ? { reason: `#${hashtag.replace(/^#/, '').toLowerCase()}` } : null;
}

// Every picture and video stands in a frame as wide as the text, in one of two shapes: lying or upright.
// Nothing is cut off: see Framed in MediaFiles.tsx. --tall: how high it may get, see tailwind.css
const LYING = 1.2;
export const frameOf = ({ width: w, height: h }: Pick<MediaFile, 'width' | 'height'>): 'lying' | 'upright' => (w && h && w / h < LYING ? 'upright' : 'lying');

const LARGER = 3; // small pictures grow to this many times their size, a sticker does not become a wall
export function mostOf({ width: w, height: h }: Pick<MediaFile, 'width' | 'height'>): { maxWidth: string; maxHeight: string } | undefined {
  if (!w || !h) return undefined;
  return { maxWidth: `min(100%, ${w * LARGER}px)`, maxHeight: `min(100%, ${h * LARGER}px)` };
}

const NARROWEST = 0.5;
const IN_A_ROW = 3;
const LOW = 4;       // a row this many times as wide as high begins to be too low
const THREE = 3.6;   // three share a row only up to here
const HEIGHT = 0.5;  // how high all rows together look best, next to their width

export interface Placed { at: number; ratio: number }
export const wide = (row: Placed[]) => row.reduce((sum, { ratio }) => sum + ratio, 0);
export const heightOfRows = (rows: Placed[][]) => rows.reduce((sum, row) => sum + 1 / wide(row), 0);

function ways(pictures: Placed[]): Placed[][][] {
  if (pictures.length === 0) return [[]];
  return [1, 2, 3].slice(0, Math.min(IN_A_ROW, pictures.length)).flatMap(n => ways(pictures.slice(n)).map(rest => [pictures.slice(0, n), ...rest]));
}

// Lower is better: neither a tower nor a strip, no row too low, and no picture much larger than the others
function faults(rows: Placed[][]): number {
  const areas = rows.flatMap(row => row.map(({ ratio }) => ratio / wide(row) ** 2));
  const low = rows.filter(row => row.length > 1).reduce((sum, row) => sum + Math.max(0, Math.log(wide(row) / LOW)), 0);
  const crowded = rows.some(row => row.length === IN_A_ROW && wide(row) > THREE) ? 100 : 0;
  return Math.abs(Math.log(heightOfRows(rows) / HEIGHT)) + 0.4 * Math.log(Math.max(...areas) / Math.min(...areas)) + low + crowded;
}

// How several pictures of a post share the place: in rows of equal width, side by side, each as high as its neighbours
// and in its own proportions. Only very tall ones get a place wider than they are.
export function rowsOf(files: Pick<MediaFile, 'width' | 'height'>[]): Placed[][] {
  const pictures = files.map(({ width, height }, at) => ({ at, ratio: Math.max(NARROWEST, width && height ? width / height : 1) }));
  const [first, ...others] = ways(pictures).map(rows => ({ rows, bad: faults(rows) })).sort((a, b) => a.rows.length - b.rows.length);
  return others.reduce((best, one) => (one.bad < best.bad - 0.001 ? one : best), first).rows;
}
