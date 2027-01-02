import { isPublicHost } from '../relays/safe';

// GIFs that the user kept from web pages, the newest first. The addresses stay on this computer.
export const GIFS_KEY = 'gifs';
const MAX = 300;

// The moving picture itself, where a site shows it under another name
export function gifAddress(address: string | undefined): string | null {
  let url: URL;
  try {
    url = new URL(address ?? '');
  } catch {
    return null;
  }
  if (url.protocol !== 'https:' || url.username || url.password || !isPublicHost(url.hostname) || url.href.length > 2000) return null;
  // GIPHY shows the same GIF as WebP: /media/<id>/200w.webp
  if (/(?:^|\.)giphy\.com$/.test(url.hostname) && url.pathname.endsWith('.webp')) url.pathname = url.pathname.replace(/\.webp$/, '.gif');
  if (!/\.gif$/i.test(url.pathname)) return null;
  if (/(?:^|\.)(?:giphy|tenor)\.com$/.test(url.hostname)) url.search = ''; // only says who looked
  url.hash = '';
  return url.href;
}

export async function getGifs(): Promise<string[]> {
  return ((await chrome.storage.local.get(GIFS_KEY))[GIFS_KEY] as string[] | undefined ?? []).filter(gifAddress);
}

// Says whether the address was one of a GIF
export async function keepGif(address: string | undefined): Promise<boolean> {
  const gif = gifAddress(address);
  if (!gif) return false;
  await chrome.storage.local.set({ [GIFS_KEY]: [gif, ...(await getGifs()).filter(g => g !== gif)].slice(0, MAX) });
  return true;
}

export async function dropGif(gif: string): Promise<void> {
  await chrome.storage.local.set({ [GIFS_KEY]: (await getGifs()).filter(g => g !== gif) });
}

export async function addGifs(gifs: string[]): Promise<void> {
  const have = await getGifs();
  await chrome.storage.local.set({ [GIFS_KEY]: [...new Set([...have, ...gifs.map(g => gifAddress(g)).filter(g => g !== null)])].slice(0, MAX) });
}
