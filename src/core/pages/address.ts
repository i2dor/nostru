import { plainLink } from '../clip/clip';
import { youtubeVideo } from '../clip/video';

// The address under which people talk about a page (NIP-73): without the part after #, and without tracking codes
export function pageAddress(address: string | undefined): string | null {
  const plain = plainLink(address);
  if (!plain) return null;
  const video = youtubeVideo(plain);
  if (video) return video;
  const url = new URL(plain);
  url.hash = '';
  return url.href;
}

// The same for all ways to write one address, so that comments made in other apps are found too
export function pageKey(address: string | undefined): string | null {
  const page = pageAddress(address);
  if (!page) return null;
  const url = new URL(page);
  url.searchParams.sort();
  return `${url.host.replace(/^www\./, '')}${url.pathname.replace(/\/+$/, '')}${url.search}`;
}

// How it can be written in a comment, for asking relays, which only find exact matches
export function writtenForms(address: string): string[] {
  const page = pageAddress(address);
  if (!page) return [];
  const url = new URL(page);
  const forms = [page];
  if (!url.search) forms.push(page.endsWith('/') ? page.slice(0, -1) : `${page}/`);
  return [...new Set(forms)];
}

export function shortAddress(address: string): string {
  return address.replace(/^https?:\/\/(?:www\.)?/, '').replace(/\/$/, '');
}
