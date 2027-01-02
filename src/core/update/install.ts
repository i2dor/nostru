import { bytesToHex } from '../keys/crypto';
import { archiveOf, MAX_ARCHIVE, type Release } from './release';
import { unzip } from './zip';

type Files = Map<string, Uint8Array<ArrayBuffer>>;
type Manifest = Record<string, unknown>;

const textOf = (files: Files, name: string) => new TextDecoder().decode(files.get(name));

async function download(version: string, onShare: (share: number) => void): Promise<Uint8Array<ArrayBuffer>> {
  const answer = await fetch(archiveOf(version), { credentials: 'omit' }).catch(() => null);
  if (answer?.status === 404) throw new Error(`Version ${version} is not on GitHub.`);
  if (!answer?.ok || !answer.body) throw new Error('GitHub did not answer. Check your internet connection and try again.');
  const total = Number(answer.headers.get('content-length')) || 0;
  const parts: Uint8Array<ArrayBuffer>[] = [];
  let size = 0;
  const reader = answer.body.getReader();
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    parts.push(value);
    size += value.length;
    if (size > MAX_ARCHIVE) { void reader.cancel(); throw new Error('The archive is much larger than it should be.'); }
    if (total) onShare(Math.min(1, size / total));
  }
  return new Uint8Array(await new Blob(parts).arrayBuffer());
}

export const hashOf = async (bytes: Uint8Array<ArrayBuffer>) => bytesToHex(new Uint8Array(await crypto.subtle.digest('SHA-256', bytes)));

function manifestIn(files: Files, version: string): Manifest {
  let manifest: Manifest | null = null;
  try { manifest = JSON.parse(textOf(files, 'manifest.json')) as Manifest; } catch { /* told below */ }
  if (manifest?.name !== 'Nostru' || manifest.version !== version) throw new Error('The archive does not hold this version of Nostru.');
  return manifest;
}

// Chrome gives its own manifest back with the names in another order
const inOrder = (value: unknown): string => JSON.stringify(value, (_, part: unknown) =>
  (part && typeof part === 'object' && !Array.isArray(part) ? Object.fromEntries(Object.entries(part).sort(([a], [b]) => (a < b ? -1 : 1))) : part));

// Those that are compared on their own, and those that say nothing about what it may do
const KNOWN = new Set(['manifest_version', 'name', 'short_name', 'version', 'version_name', 'description', 'icons', 'author', 'homepage_url', 'default_locale', 'minimum_chrome_version', 'action', 'background', 'side_panel', 'options_ui', 'options_page',
  'permissions', 'host_permissions', 'optional_permissions', 'optional_host_permissions', 'content_scripts', 'externally_connectable', 'web_accessible_resources', 'sandbox', 'update_url', 'content_security_policy', 'declarative_net_request', 'protocol_handlers', 'chrome_url_overrides', 'oauth2', 'key']);

// What the new version may do that this one may not. Chrome does not ask about it for a loaded folder, so Nostru does.
export function asksMore(next: Manifest, now: Manifest): string[] {
  const list = (value: unknown) => (Array.isArray(value) ? value.filter((v): v is string => typeof v === 'string') : []);
  // Where a script runs by itself, and how: in frames too, or as a part of the page
  const scripts = (from: Manifest) => (Array.isArray(from.content_scripts) ? from.content_scripts as ({ matches?: unknown; world?: unknown; all_frames?: unknown; match_about_blank?: unknown; match_origin_as_fallback?: unknown } | null)[] : [])
    .flatMap(script => list(script?.matches).map(site => `a script on ${site}${script?.world === 'MAIN' ? ', inside the page' : ''}${script?.all_frames || script?.match_about_blank || script?.match_origin_as_fallback ? ', in its frames too' : ''}`));
  const later = (from: Manifest) => [...list(from.optional_permissions), ...list(from.optional_host_permissions)].map(what => `to ask later for ${what}`);
  // Which sites or extensions may send Nostru messages
  const callers = (from: Manifest) => {
    const { matches, ids } = (from.externally_connectable ?? {}) as { matches?: unknown; ids?: unknown };
    return [...list(matches), ...list(ids)].map(who => `messages from ${who}`);
  };
  const extra = (of: (from: Manifest) => string[]) => { const before = of(now); return [...new Set(of(next))].filter(one => !before.includes(one)); };
  const others = ([['web_accessible_resources', 'files that websites can open'], ['sandbox', 'pages with looser rules'], ['update_url', 'updates from another place'],
    ['content_security_policy', 'other rules for its own pages'], ['declarative_net_request', 'rules for what the browser loads'], ['protocol_handlers', 'links of a kind that it opens'], ['chrome_url_overrides', 'a page of Chrome that it replaces'], ['oauth2', 'a sign-in with Google'], ['key', 'another identity']] as const)
    // Without rules of its own Chrome's looser ones hold, and without the key it is another extension
    .filter(([key]) => (next[key] !== undefined || key === 'content_security_policy' || key === 'key') && inOrder(next[key]) !== inOrder(now[key])).map(([, what]) => what);
  // Places that a script left out so far
  const left = (from: Manifest) => (Array.isArray(from.content_scripts) ? from.content_scripts as ({ exclude_matches?: unknown; exclude_globs?: unknown } | null)[] : []).flatMap(script => [...list(script?.exclude_matches), ...list(script?.exclude_globs)]);
  const entered = left(now).filter(site => !left(next).includes(site)).map(site => `a script also on ${site}`);
  // A part that Nostru never had, whatever Chrome does with it
  const parts = Object.keys(next).filter(key => !(key in now) && !KNOWN.has(key)).map(key => `a new part: ${key}`);
  const have = new Set([...list(now.permissions), ...list(now.host_permissions)]);
  const covered = (permission: string) => have.has(permission) || (permission.startsWith('https://') && have.has('https://*/*'));
  return [...[...list(next.permissions), ...list(next.host_permissions)].filter(permission => !covered(permission)), ...extra(scripts), ...extra(later), ...extra(callers), ...others, ...entered, ...parts];
}

export class WrongArchiveError extends Error {
  constructor() {
    super('The archive on GitHub is not the one that the maker of Nostru signed. Nothing was changed. Do not install it by hand either, and tell the maker.');
    this.name = 'WrongArchiveError';
  }
}

// The new version, only if it is exactly what the maker signed for
export async function getVersion({ version, hash }: Pick<Release, 'version' | 'hash'>, onShare: (share: number) => void): Promise<{ files: Files; more: string[] }> {
  const bytes = await download(version, onShare);
  if (await hashOf(bytes) !== hash) throw new WrongArchiveError();
  const files = await unzip(bytes);
  return { files, more: asksMore(manifestIn(files, version), chrome.runtime.getManifest()) };
}

// What an archive that the user downloaded asks for. Only for one whose hash was compared already.
export const moreIn = async (bytes: Uint8Array<ArrayBuffer>, version: string): Promise<string[]> => asksMore(manifestIn(await unzip(bytes), version), chrome.runtime.getManifest());

const own = async (name: string) => {
  const answer = await fetch(chrome.runtime.getURL(name), { cache: 'no-store' }).catch(() => null);
  return answer?.ok ? new Uint8Array(await answer.arrayBuffer()) : null;
};

export async function readOwn(name: string): Promise<string | null> {
  const bytes = await own(name);
  return bytes && new TextDecoder().decode(bytes);
}

const same = (a: Uint8Array, b: Uint8Array) => a.length === b.length && a.every((byte, i) => byte === b[i]);

// For the maker, before signing: the archive on GitHub has to hold the very files that run here. Returns its hash.
export async function checkPublished(version: string, onShare: (share: number) => void): Promise<string> {
  const bytes = await download(version, onShare).catch((err: Error) => {
    throw err.message.endsWith('is not on GitHub.') ? new Error(`Version ${version} is not on GitHub yet. Publish it there first.`) : err;
  });
  const files = await unzip(bytes);
  manifestIn(files, version);
  for (const [name, content] of files) {
    const here = await own(name);
    if (!here || !same(here, content)) throw new Error(`The archive on GitHub is not the same as the Nostru that runs here: ${name} differs. Nothing was signed.`);
  }
  return hashOf(bytes);
}

// Kept over the restart, so that Nostru can say how it went
export const UPDATING_KEY = 'nostru:updating';
const RESTART_MS = 10 * 60_000;

export async function restartInto(version: string): Promise<void> {
  await chrome.storage.local.set({ [UPDATING_KEY]: { to: version, at: Date.now() } });
  chrome.runtime.reload();
}

// null when no update was going on
export async function howItWent(): Promise<'done' | 'again' | null> {
  const was = (await chrome.storage.local.get(UPDATING_KEY))[UPDATING_KEY] as { to: string; at: number } | undefined;
  if (!was) return null;
  await chrome.storage.local.remove(UPDATING_KEY);
  if (Date.now() - was.at > RESTART_MS) return null;
  return chrome.runtime.getManifest().version === was.to ? 'done' : 'again';
}
