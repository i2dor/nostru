// What the user picked on a web page with a right click, on its way into a new post. Nothing is posted by itself:
// it waits in the text box until the user presses Post.
export type Surface = 'panel' | 'tab';

export interface Clip {
  page: string;
  title?: string;
  text?: string;
  link?: string;
  picture?: string;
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
const ALT_MS = 1000;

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

type Click = Pick<chrome.contextMenus.OnClickData, 'pageUrl' | 'selectionText' | 'linkUrl' | 'srcUrl' | 'mediaType'>;
type FromTab = Pick<chrome.tabs.Tab, 'title' | 'url' | 'windowId'>;

// A picture counts before marked words, those before a link, and the page itself comes last
export function clipFrom(click: Click, tab: FromTab, surface: Surface, now = Date.now()): Clip | null {
  const page = plainLink(click.pageUrl ?? tab.url);
  if (!page) return null;
  const clip: Clip = { page, surface, windowId: tab.windowId, at: now };
  const text = click.selectionText?.trim();
  const link = plainLink(click.linkUrl);
  if (click.mediaType === 'image' && click.srcUrl) clip.picture = click.srcUrl.length > MAX_PICTURE_ADDRESS ? 'about:blank' : click.srcUrl;
  else if (text) clip.text = text.length > MAX_TEXT ? `${text.slice(0, MAX_TEXT)}...` : text;
  else if (link) clip.link = link;
  else {
    const title = tab.title?.replace(/\s+/g, ' ').trim().slice(0, MAX_TITLE);
    if (title && plainLink(title) === null) clip.title = title;
  }
  return clip;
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

const FILE_NAME = /^\S+\.(?:jpe?g|png|gif|webp|avif|svg|bmp)$/i;

export function tidyAlt(found: unknown): string {
  const text = typeof found === 'string' ? found.replace(/\s+/g, ' ').trim() : '';
  return FILE_NAME.test(text) ? '' : text.slice(0, MAX_ALT);
}

// The description that the page gives to the picture under the click. Chrome does not hand it over with the click,
// so Nostru looks it up in the page, once. Empty when there is none, or when the page is slow or out of reach.
export async function altOf(click: Pick<chrome.contextMenus.OnClickData, 'srcUrl' | 'frameId'>, tabId: number | undefined): Promise<string> {
  if (!click.srcUrl || click.srcUrl.length > MAX_PICTURE_ADDRESS || tabId === undefined) return '';
  try {
    const answer = await Promise.race([
      chrome.scripting.executeScript({
        target: { tabId, frameIds: [click.frameId ?? 0] }, func: altOnPage, args: [click.srcUrl], injectImmediately: true,
      }),
      new Promise<null>(resolve => { setTimeout(() => resolve(null), ALT_MS); }),
    ]);
    return tidyAlt(answer?.[0]?.result);
  } catch {
    return '';
  }
}

// The page that a picture or some words come from, which the user can leave out. A link, or the page itself, is what
// the post is about.
export function sourceOf(clip: Clip): string | null {
  return clip.picture || clip.text ? clip.page : null;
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

export function clipText(clip: Clip, source = true): string {
  if (clip.picture) return source ? clip.page : '';
  if (clip.text) return source ? `"${clip.text}"\n\n${clip.page}` : `"${clip.text}"`;
  if (clip.link) return clip.link;
  return clip.title ? `${clip.title}\n${clip.page}` : clip.page;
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
  const answer = await fetch(address, { credentials: 'omit', referrerPolicy: 'no-referrer', signal: AbortSignal.timeout(PICTURE_MS) });
  if (!answer.ok) throw new Error(`status ${answer.status}`);
  const blob = await answer.blob();
  const name = inside ? '' : new URL(address).pathname.split('/').pop();
  return new File([blob], name || 'picture', { type: blob.type });
}
