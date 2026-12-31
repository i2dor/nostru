import { reach } from '../access';
import { startOf, startingAt, tidySeen, titleInList, videoFile, videoOnPage, videoTitle, youtubeId, youtubeVideo, type Seen } from './video';
import { tidyContext, wordsAround } from '../pages/highlights';

// What the user picked on a web page with a right click, on its way into a new post. Nothing is posted by itself:
// it waits in the text box until the user presses Post.
export type Surface = 'panel' | 'tab';

export interface Clip {
  page: string;
  title?: string;
  text?: string;
  link?: string;
  picture?: string;
  video?: string; // the address of the file, where the video is one
  shownOn?: string; // the page on another site that shows the YouTube video
  start?: number; // the second that a YouTube video had reached
  fromStart?: boolean; // the moment is offered, but was not what the user pointed at
  context?: string; // the words around the marked ones
  poster?: string; // the picture that the page shows for a video or a link, which the user can add
  alt?: string; // what the page says about the picture, for people who cannot see it
  surface: Surface;
  windowId: number;
  at: number;
}

const KEY = 'nostru:clip'; // in the session storage, which is memory only
const FRESH_MS = 10 * 60_000; // time to unlock the account
const MAX_TEXT = 5000;
const MAX_TITLE = 200;
const MAX_PICTURE_ADDRESS = 4_000_000; // some pages write the whole picture into its address
const PICTURE_MS = 30_000;
const MAX_ALT = 500; // the same as in the box under the picture
const PAGE_MS = 1000;

const TRACKING = /^(?:utm_.+|fbclid|gclid|gbraid|wbraid|dclid|msclkid|yclid|twclid|ttclid|igshid|igsh|mc_[ce]id|_hsenc|_hsmi|vero_id|wickedid)$/i;

// Takes out what only tells sites who sent the visitor, and which words were marked on the page
export function plainLink(address: string | undefined): string | null {
  let url: URL;
  try {
    url = new URL(address ?? '');
  } catch {
    return null;
  }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') return null;
  const tracked = [...url.searchParams.keys()].filter(name => TRACKING.test(name));
  const marked = url.hash.includes(':~:');
  if (!tracked.length && !marked && !url.username && !url.password) return address as string; // as written
  for (const name of tracked) url.searchParams.delete(name);
  if (marked) url.hash = url.hash.split(':~:')[0];
  url.username = '';
  url.password = '';
  return url.href.replace(/#$/, '');
}

type Click = Pick<chrome.contextMenus.OnClickData, 'pageUrl' | 'selectionText' | 'linkUrl' | 'srcUrl' | 'mediaType' | 'frameUrl'>;
type InPage = Pick<chrome.contextMenus.OnClickData, 'srcUrl' | 'frameId'>;
type FromTab = Pick<chrome.tabs.Tab, 'title' | 'url' | 'windowId'>;

// A picture counts before marked words, those before a video, that before a link, and the page itself comes last
export function clipFrom(click: Click, tab: FromTab, surface: Surface, now = Date.now()): Clip | null {
  const page = plainLink(click.pageUrl ?? tab.url);
  if (!page) return null;
  const clip: Clip = { page, surface, windowId: tab.windowId, at: now };
  const text = click.selectionText?.trim();
  const link = plainLink(click.linkUrl);
  const listed = youtubeVideo(link);
  // A click on the title or the small picture of a YouTube video means the video
  if (listed && !text && (click.mediaType !== 'image' || youtubeSite(page) || smallPicture(click.srcUrl))) {
    clip.page = listed;
    if (!youtubeSite(page)) clip.shownOn = page;
    const start = startOf(link ?? '');
    if (start) clip.start = start; // the link was to a moment, as in a list of chapters
    if (listed === youtubeVideo(page)) setTitle(clip, tab.title);
  }
  else if (click.mediaType === 'image' && click.srcUrl) clip.picture = click.srcUrl.length > MAX_PICTURE_ADDRESS ? 'about:blank' : click.srcUrl;
  else if (text) clip.text = text.length > MAX_TEXT ? `${text.slice(0, MAX_TEXT)}...` : text;
  else if (click.mediaType === 'video') pointAtVideo(clip, click, tab);
  else if (link) clip.link = link;
  else {
    const player = youtubeVideo(click.frameUrl);
    clip.page = player ?? youtubeVideo(page) ?? page;
    if (player) clip.shownOn = page;
    else setTitle(clip, tab.title); // around a player, the tab has the title of the page
  }
  return clip;
}

const smallPicture = (address: string | undefined) => /^https:\/\/(?:i\d*|img)\.(?:ytimg|youtube)\.com\//.test(address ?? '');
const youtubeSite = (page: string) => /(?:^|\.)youtube\.com$/.test(new URL(page).hostname);

function setTitle(clip: Clip, title: string | undefined): void {
  const isVideo = !!youtubeVideo(clip.page);
  const words = (isVideo ? videoTitle(title) : (title ?? '').replace(/\s+/g, ' ').trim()).slice(0, MAX_TITLE);
  if (words && plainLink(words) === null) clip.title = words;
}

function pointAtVideo(clip: Clip, click: Click, tab: FromTab): void {
  const player = youtubeVideo(click.frameUrl);
  if (player) {
    clip.shownOn = clip.page;
    clip.page = player;
    return;
  }
  const file = videoFile(click.srcUrl);
  if (file) clip.video = file;
  else clip.page = youtubeVideo(clip.page) ?? clip.page;
  setTitle(clip, tab.title);
}

// Whether the page knows more about the click than Chrome tells
export function asksPage(clip: Clip, click: Pick<Click, 'mediaType' | 'linkUrl'>): boolean {
  if (clip.picture || clip.link || clip.video || clip.text) return true;
  return click.mediaType === 'video' || !!youtubeVideo(clip.page);
}

// Runs inside the page, so it can use nothing from outside of it
export function altOnPage(address: string): string {
  let found = '';
  for (const image of Array.from(document.images)) {
    if (image.currentSrc !== address && image.src !== address) continue;
    found = image.alt.trim() || image.getAttribute('aria-label')?.trim() || image.title.trim();
    if (found) break;
  }
  return found.slice(0, 2000);
}

// Runs inside the page, so it can use nothing from outside of it. Gives the words of the link: on many sites the one over
// a small picture has them only for people who cannot see it, and shows the length of a video. A short word such as
// "here" says nothing.
export function nameOfLink(address: string): string {
  const useful = (words: string | null | undefined) => {
    const line = (words ?? '').replace(/\s+/g, ' ').trim();
    return /\p{L}.* .*\p{L}|\p{L}{8}/u.test(line) ? line : '';
  };
  for (const link of Array.from(document.querySelectorAll<HTMLAnchorElement>('a[href]'))) {
    if (link.href !== address) continue;
    const lines = link.innerText.split('\n').map(useful).sort((a, b) => b.length - a.length);
    const name = useful(link.querySelector('h1, h2, h3, h4, h5, h6')?.textContent) || useful(link.getAttribute('aria-label'))
      || useful(link.title) || lines[0] || useful(link.querySelector('img')?.alt);
    if (name) return name.slice(0, 2000);
  }
  return '';
}

// Runs inside the page, so it can use nothing from outside of it. Gives the picture of the link, which can also stand under
// or beside it, or the one that a video shows before it plays, or the one that the page gives to sites that link to it.
export function posterOnPage(address: string): string {
  const shown = (image: HTMLImageElement | null | undefined) => (image && image.naturalWidth >= 100 ? image.currentSrc || image.src : '');
  const same = (link: HTMLAnchorElement, other: HTMLAnchorElement) => link.origin === other.origin && link.pathname === other.pathname;
  const links = Array.from(document.querySelectorAll<HTMLAnchorElement>('a[href]')).filter(link => link.href === address);
  for (const link of links) {
    let around: Element | null = link;
    for (let up = 0; around && up < 4; up++, around = around.parentElement) {
      if (Array.from(around.querySelectorAll<HTMLAnchorElement>('a[href]')).some(other => !same(link, other))) break; // the picture of something else
      const found = Array.from(around.querySelectorAll('img')).map(shown).find(Boolean);
      if (found) return found;
    }
  }
  if (links.length) return '';
  const videos = Array.from(document.querySelectorAll('video'));
  const video = videos.find(v => address && (v.currentSrc === address || v.src === address)) ?? videos.find(v => !v.paused) ?? videos[0];
  if (!video) return '';
  if (video.poster) return video.poster;
  if (video.closest('article') || videos.length > 3) return ''; // one of many, so the picture of the page is not about it
  const named = document.querySelector<HTMLMetaElement>('meta[property="og:image"], meta[name="og:image"], meta[name="twitter:image"]')?.content;
  return named ? new URL(named, document.baseURI).href : '';
}

export function tidyPoster(found: unknown): string {
  if (typeof found !== 'string' || found.length > MAX_PICTURE_ADDRESS) return '';
  return /^(?:https:\/\/|data:image\/)/.test(found) ? found : '';
}

export function tidyName(found: unknown): string {
  const name = typeof found === 'string' ? found.replace(/\s+/g, ' ').trim() : '';
  if (plainLink(name) || /^\S+\.\S+$/.test(name)) return '';
  return name.length > MAX_TITLE ? `${name.slice(0, MAX_TITLE)}...` : name;
}

const FILE_NAME = /^\S+\.(?:jpe?g|png|gif|webp|avif|svg|bmp)$/i;

export function tidyAlt(found: unknown): string {
  const text = typeof found === 'string' ? found.replace(/\s+/g, ' ').trim() : '';
  return FILE_NAME.test(text) ? '' : text.slice(0, MAX_ALT);
}

// Chrome does not hand over the description of a picture or the moment of a video with the click, so Nostru looks them
// up in the page, once. Undefined when the page is slow or out of reach.
async function askPage(func: (address: string) => unknown, click: InPage, tabId: number | undefined, about = click.srcUrl ?? ''): Promise<unknown> {
  if (tabId === undefined || about.length > MAX_PICTURE_ADDRESS) return undefined;
  try {
    const answer = await Promise.race([
      chrome.scripting.executeScript({
        target: { tabId, frameIds: [click.frameId ?? 0] }, func, args: [about], injectImmediately: true,
      }),
      new Promise<null>(resolve => { setTimeout(() => resolve(null), PAGE_MS); }),
    ]);
    return answer?.[0]?.result;
  } catch {
    return undefined;
  }
}

export async function altOf(click: InPage, tabId: number | undefined): Promise<string> {
  return click.srcUrl ? tidyAlt(await askPage(altOnPage, click, tabId)) : '';
}

export function withSeen(clip: Clip, seen: Seen, onVideo: boolean): Clip {
  if (youtubeVideo(clip.page)) {
    const out = { ...clip };
    if (!out.title) setTitle(out, seen.title);
    if (seen.time) out.start = seen.time;
    if (seen.time && !onVideo) out.fromStart = true;
    return out;
  }
  const post = plainLink(seen.post);
  if (!post || post === clip.page || new URL(post).host !== new URL(clip.page).host) return clip;
  const { title: _ofTheList, ...rest } = clip;
  return { ...rest, page: post };
}

export async function lookInPage(clip: Clip, click: InPage & Pick<Click, 'mediaType' | 'linkUrl'>, tab: Pick<chrome.tabs.Tab, 'id' | 'title'>): Promise<Clip> {
  const [seen, poster] = await Promise.all([look(clip, click, tab.id), posterOf(clip, click, tab.id)]);
  const found = poster ? { ...seen, poster } : seen;
  // A player that does not say what it plays: the title of the page around it tells more than none
  if (found.shownOn && !found.title) setTitle(found, tab.title);
  return found;
}

// A post with a YouTube video shows the picture of the video anyway
async function posterOf(clip: Clip, click: InPage & Pick<Click, 'mediaType' | 'linkUrl'>, tabId: number | undefined): Promise<string> {
  if (clip.picture || clip.text || (!clip.link && !clip.video && (click.mediaType !== 'video' || youtubeVideo(clip.page)))) return '';
  return tidyPoster(await askPage(posterOnPage, click, tabId, clip.link ? click.linkUrl : click.srcUrl));
}

async function look(clip: Clip, click: InPage & Pick<Click, 'mediaType' | 'linkUrl'>, tabId: number | undefined): Promise<Clip> {
  if (clip.picture) {
    const alt = await altOf(click, tabId);
    return alt ? { ...clip, alt } : clip;
  }
  if (clip.text) {
    const context = tidyContext(await askPage(wordsAround, click, tabId), clip.text);
    return context ? { ...clip, context } : clip;
  }
  if (clip.link) {
    const title = tidyName(await askPage(nameOfLink, click, tabId, click.linkUrl));
    return title ? { ...clip, title } : clip;
  }
  if (clip.video) return clip;
  const listed = youtubeId(click.linkUrl);
  if (listed) return clip.title ? { ...clip } : withSeen(clip, tidySeen(await askPage(titleInList, click, tabId, listed)), true);
  return withSeen(clip, tidySeen(await askPage(videoOnPage, click, tabId)), click.mediaType === 'video');
}

// The page that a picture, a video or some words come from, which the user can leave out. A link, or the page itself,
// is what the post is about.
export function sourceOf(clip: Clip): string | null {
  if (clip.shownOn) return clip.shownOn;
  return clip.picture || clip.text || (clip.video && clip.video !== clip.page) ? clip.page : null;
}

// The address stands on a line of its own
export function hasSource(content: string, address: string): boolean {
  return content.split('\n').some(line => line.trim() === address);
}

export function withSource(content: string, address: string, on: boolean): string {
  if (hasSource(content, address) === on) return content;
  if (on) return `${content.trimEnd()}\n\n${address}`;
  const lines = content.split('\n');
  for (let i = lines.length - 1; i >= 0; i--) {
    if (lines[i]?.trim() !== address) continue;
    const alone = i > 0 && !lines[i - 1].trim() && !lines[i + 1]?.trim();
    lines.splice(alone ? i - 1 : i, alone ? 2 : 1); // with the empty line that kept it apart
  }
  return lines.join('\n');
}

// Puts one address in the place of another
export function swapLine(content: string, from: string, to: string): string {
  if (!hasSource(content, from)) return withSource(content, to, true);
  return content.split('\n').map(line => (line.trim() === from ? to : line)).join('\n');
}

export function clipText(clip: Clip, source = true): string {
  if (clip.picture) return source ? clip.page : '';
  if (clip.text) return source ? `"${clip.text}"\n\n${clip.page}` : `"${clip.text}"`;
  if (clip.link) return clip.title ? `${clip.title}\n${clip.link}` : clip.link;
  const address = clip.video ?? (clip.start && !clip.fromStart ? startingAt(clip.page, clip.start) : clip.page);
  const from = source ? sourceOf(clip) : null;
  return `${clip.title ? `${clip.title}\n` : ''}${address}${from ? `\n\n${from}` : ''}`;
}

// Takes the marked words and their page out of a post again, for when they go out as a highlight
export function withoutQuote(content: string, clip: Clip): string {
  return withSource(content.replace(`"${clip.text}"`, ''), clip.page, false).trim();
}

export async function saveClip(clip: Clip): Promise<void> {
  await chrome.storage.session.set({ [KEY]: clip });
}

// Gives the clip once, and only to the Nostru that was opened for it
export async function takeClip(surface: Surface, windowId?: number): Promise<Clip | null> {
  const clip = (await chrome.storage.session.get(KEY))[KEY] as Clip | undefined;
  if (!clip || clip.surface !== surface || (surface === 'panel' && clip.windowId !== windowId)) return null;
  await chrome.storage.session.remove(KEY);
  return Date.now() - clip.at < FRESH_MS ? clip : null;
}

export function onClip(listener: () => void): () => void {
  const changed = (changes: Record<string, chrome.storage.StorageChange>) => { if (changes[KEY]?.newValue) listener(); };
  chrome.storage.session.onChanged.addListener(changed);
  return () => chrome.storage.session.onChanged.removeListener(changed);
}

export async function fetchPicture(address: string): Promise<File> {
  const inside = address.startsWith('data:image/');
  if (!inside && !address.startsWith('https://')) throw new Error('not reachable');
  const answer = await reach(address, { credentials: 'omit', referrerPolicy: 'no-referrer', signal: AbortSignal.timeout(PICTURE_MS) });
  if (!answer.ok) throw new Error(`status ${answer.status}`);
  const blob = await answer.blob();
  const name = inside ? '' : new URL(address).pathname.split('/').pop();
  return new File([blob], name || 'picture', { type: blob.type });
}
