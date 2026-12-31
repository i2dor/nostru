import { getPageComments, getSitesOn } from './store/settings';

// Nostru starts without access to any website. Relays need none, pictures neither, and most servers answer everyone.
// Chrome asks the user when a function needs more, and the access goes back when the last such function is turned off.
export const ALL_SITES = ['https://*/*'];
const PLAIN_HTTP = 'http://*/*';
export const GITHUB = ['https://github.com/*', 'https://*.githubusercontent.com/*'];

export async function hasAccess(origins: string[]): Promise<boolean> {
  try { return await chrome.permissions.contains({ origins }); } catch { return false; }
}

// Chrome shows its question only right after a click, so nothing slow may come before this
export const askAccess = (origins: string[]): Promise<boolean> => chrome.permissions.request({ origins }).catch(() => false);
export const askForSignIn = () => askAccess([...ALL_SITES, PLAIN_HTTP]);

export const needsAllSites = async () => (await getSitesOn()) || (await getPageComments());

export async function giveBack(): Promise<void> {
  if (await needsAllSites()) return;
  for (const origin of [...ALL_SITES, PLAIN_HTTP]) if (await hasAccess([origin])) await chrome.permissions.remove({ origins: [origin] }).catch(() => false);
}

// The types of these two events leave out removeListener
const changes = () => [chrome.permissions.onAdded, chrome.permissions.onRemoved] as unknown as Record<'addListener' | 'removeListener', (listener: () => void) => void>[];

export function onAccess(listener: () => void): () => void {
  for (const event of changes()) event.addListener(listener);
  return () => { for (const event of changes()) event.removeListener(listener); };
}

// --- one server that does not answer without it ---

export const patternOf = (host: string) => `https://${host}/*`;

let closed: string | null = null;
const listeners = new Set<() => void>();
export const closedHost = () => closed;
export function setClosedHost(host: string | null): void {
  if (host === closed) return;
  closed = host;
  for (const tell of listeners) tell();
}
export function onClosedHost(listener: () => void): () => void {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

// Like fetch, for something that the user asked for. Some servers answer only their own pages, unless Chrome gives
// Nostru access to them. Chrome does not say why an answer is missing, so then the user can allow that one server.
export async function reach(address: string, how?: RequestInit): Promise<Response> {
  try {
    return await fetch(address, how);
  } catch (err) {
    const url = new URL(address);
    if (!(err instanceof TypeError) || url.protocol !== 'https:' || await hasAccess([patternOf(url.hostname)])) throw err;
    setClosedHost(url.hostname);
    throw new Error(`${url.hostname} did not answer. It may need your permission: see the top of Nostru.`);
  }
}
