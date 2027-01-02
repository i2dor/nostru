import { decode } from 'nostr-tools/nip19';
import { youtubeVideo } from '../clip/video';

// Who made the web page next to Nostru, when the page itself says so. Anyone can write any name on a page, so what
// Nostru shows says where it found the name, and whether the person's own profile names the site too.

const CODE = /(?:npub|nprofile|nevent|naddr)1[02-9ac-hj-np-z]{20,}/g;
const SITE_MS = 8000;
const MAX_NAMED = 5;

export interface PageNames { said: string[]; linked: string[]; text: string[] }

// 'said': the page says that this is its author. 'address': the address of the page belongs to this person.
// 'linked': the only account that the page links to or writes out. 'site': the account that the website gives for itself.
export type FoundIn = 'said' | 'address' | 'linked' | 'site';
export interface PageAuthor { pubkey: string; in: FoundIn }

// Runs inside the page, so it can use nothing from outside of it
export function namesOnPage(): PageNames {
  const has = (text: string) => /(?:npub|nprofile|nevent|naddr)1[02-9ac-hj-np-z]{20,}/.test(text);
  const said: string[] = [];
  for (const meta of document.querySelectorAll<HTMLMetaElement>('meta[name], meta[property]')) {
    const name = (meta.getAttribute('name') ?? meta.getAttribute('property') ?? '').toLowerCase();
    if (/^(?:nostr(?::.+)?|author|article:author|og:article:author|twitter:creator)$/.test(name) && has(meta.content)) said.push(meta.content);
  }
  for (const link of document.querySelectorAll<HTMLElement>('link[rel~="author"], link[rel~="me"], a[rel~="author"], a[rel~="me"]')) {
    const href = link.getAttribute('href') ?? '';
    if (has(href)) said.push(href);
  }
  for (const script of document.querySelectorAll('script[type="application/ld+json"]')) {
    // Only the author of the page itself, not those of comments that it lists
    try {
      const data = JSON.parse(script.textContent ?? '') as unknown;
      for (const item of (Array.isArray(data) ? data : [data]) as { author?: unknown }[]) {
        const text = JSON.stringify(item?.author ?? '');
        if (has(text)) said.push(text);
      }
    } catch { /* not for us */ }
  }
  const linked: string[] = [];
  for (const link of document.querySelectorAll('a[href*="npub1"], a[href*="nprofile1"]')) {
    if (linked.length >= 200) break;
    linked.push(link.getAttribute('href') ?? '');
  }
  const text = (document.body?.innerText ?? '').slice(0, 500_000).match(/npub1[02-9ac-hj-np-z]{58}/g) ?? [];
  const cut = (list: string[]) => list.slice(0, 200).map(item => item.slice(0, 2000));
  return { said: cut(said), linked: cut(linked), text: cut(text) };
}

// The account behind a code: a person, or whoever wrote the post that it names
function personIn(code: string): string | null {
  try {
    const found = decode(code);
    if (found.type === 'npub') return found.data;
    if (found.type === 'nprofile' || found.type === 'naddr') return found.data.pubkey;
    if (found.type === 'nevent') return found.data.author ?? null;
  } catch { /* cut short, or with a mistake */ }
  return null;
}

const peopleIn = (texts: unknown): string[] => [...new Set((Array.isArray(texts) ? texts : [])
  .flatMap((text: unknown) => (typeof text === 'string' ? text.match(CODE) ?? [] : []))
  .flatMap(code => personIn(code) ?? []))];

// What the page says counts more than what its address says, and that more than a link. Several people behind plain
// links tell nothing about the author: they may be in the comments.
export function authorsFrom(address: string, found: unknown): PageAuthor[] {
  const { said, linked, text } = (typeof found === 'object' && found !== null ? found : {}) as Partial<PageNames>;
  const saying = peopleIn(said);
  if (saying.length) return saying.slice(0, MAX_NAMED).map(pubkey => ({ pubkey, in: 'said' }));
  const own = peopleIn([readable(address)]);
  if (own.length === 1) return [{ pubkey: own[0], in: 'address' }];
  const links = peopleIn(linked);
  const only = links.length ? links : peopleIn(text);
  return only.length === 1 ? [{ pubkey: only[0], in: 'linked' }] : [];
}

function readable(text: string): string {
  try { return decodeURIComponent(text); } catch { return text; }
}

export async function authorsOnPage(tabId: number, address: string): Promise<PageAuthor[]> {
  try {
    const [answer] = await chrome.scripting.executeScript({ target: { tabId }, func: namesOnPage });
    return authorsFrom(address, answer?.result);
  } catch {
    return authorsFrom(address, null); // the page lets nobody in
  }
}

// Sites where everyone writes: the account of the site says nothing about one page
const FOR_EVERYONE = /(?:^|\.)(?:youtube|x|twitter|facebook|instagram|reddit|medium|substack|github|wikipedia|linkedin|tiktok|telegram|t)\.(?:com|org|me)$/;

// NIP-05: a website can name an account for itself, under the name _. Asks only the site that is open anyway.
export async function authorOfSite(address: string): Promise<PageAuthor | null> {
  const url = new URL(address);
  if (url.protocol !== 'https:' || youtubeVideo(address) || FOR_EVERYONE.test(url.hostname)) return null;
  try {
    const answer = await fetch(`${url.origin}/.well-known/nostr.json?name=_`, {
      redirect: 'error', credentials: 'omit', referrerPolicy: 'no-referrer', signal: AbortSignal.timeout(SITE_MS),
    });
    if (!answer.ok) return null;
    const { names } = await answer.json() as { names?: Record<string, unknown> };
    const pubkey = names?._;
    return typeof pubkey === 'string' && /^[0-9a-f]{64}$/.test(pubkey) ? { pubkey, in: 'site' } : null;
  } catch {
    return null;
  }
}

const hostOf = (text: string | undefined): string => {
  try {
    return new URL(/^https?:\/\//i.test(text ?? '') ? text! : `https://${text}`).hostname.replace(/^www\./, '').toLowerCase();
  } catch {
    return '';
  }
};

// The profile names the site too, so the two belong together. `checked`: the profile's own name@domain was looked up.
export function namesSite(profile: { website?: string; nip05?: string } | null, checked: boolean, address: string): boolean {
  const site = hostOf(address);
  if (!site || !profile || FOR_EVERYONE.test(site)) return false;
  return (!!profile.website && hostOf(profile.website) === site) || (checked && hostOf(profile.nip05?.split('@').pop()) === site);
}
