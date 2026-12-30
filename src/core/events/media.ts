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

export function isMediaKind(kind: number | undefined): boolean {
  return MEDIA_KINDS.includes(kind ?? 1);
}

// Plain http would show the file, and who looks at it, to everyone on the way
export function safeUrl(value: string | undefined): string | null {
  try {
    const url = new URL(value ?? '');
    return url.protocol === 'https:' && !url.username && !url.password ? url.href : null;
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
  const safe = (values: string[]) => values.flatMap(v => safeUrl(v) ?? []);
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
  return post.content.split(/(\s+)/).filter(word => !shown.has(safeUrl(word) ?? '')).join('').trim();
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

const SHOWN_FILE = /https:\/\/\S+\.(?:jpe?g|png|gif|webp|avif|mp4|webm|mov|m4v)(?:[?#]\S*)?(?=\s|$)/i;

// Whether a post is worth a place among pictures and videos: a media post, or a note with such a file in it
export function hasMedia(post: Post): boolean {
  const media = mediaOf(post);
  if (media) return media.files.length > 0;
  return post.kind === 1 && (SHOWN_FILE.test(post.content) || linkedFiles(post.tags).size > 0);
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

// The place of a file in its own proportions, also while it loads, so the posts below it do not jump.
// --tall: how high it may get, see tailwind.css
export function shape({ width: w, height: h }: Pick<MediaFile, 'width' | 'height'>): { width: string; aspectRatio: string } | undefined {
  if (!w || !h) return undefined;
  const ratio = Math.round((w * 1000) / h) / 1000;
  return { width: `min(100%, ${w}px, calc(var(--tall) * ${ratio}), ${Math.round(ratio * 80)}vh)`, aspectRatio: `${w} / ${h}` };
}

const NARROWEST = 0.5;
const WIDEST = 3;
const FULL = 1.8;    // a row as wide as this, next to its height, is full
const IN_A_ROW = 3;

// How several pictures share the place: rows of up to three, each as high as its neighbours and in its own proportions.
// Only very long or very tall ones lose their edges.
export function rowsOf(files: Pick<MediaFile, 'width' | 'height'>[]): { at: number; ratio: number }[][] {
  const rows: { at: number; ratio: number }[][] = [];
  const wide = (row: { ratio: number }[]) => row.reduce((sum, { ratio }) => sum + ratio, 0);
  files.forEach(({ width, height }, at) => {
    const one = { at, ratio: Math.min(WIDEST, Math.max(NARROWEST, width && height ? width / height : 1)) };
    const last = rows[rows.length - 1];
    if (last && last.length < IN_A_ROW && wide(last) < FULL) last.push(one);
    else rows.push([one]);
  });
  // A single tall picture at the end would be higher than all the others together
  const [before, end] = rows.slice(-2);
  if (end?.length === 1 && end[0].ratio < 1.2 && before.length <= IN_A_ROW) { before.push(end[0]); rows.pop(); }
  return rows;
}
