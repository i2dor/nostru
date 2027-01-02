import { bytesToHex } from '../keys/crypto';
import { archiveOf, MAX_ARCHIVE, type Release } from './release';
import { unzip } from './zip';

type Files = Map<string, Uint8Array<ArrayBuffer>>;
interface Manifest { name?: unknown; version?: unknown; permissions?: unknown; host_permissions?: unknown; content_scripts?: unknown; externally_connectable?: unknown; web_accessible_resources?: unknown; sandbox?: unknown; update_url?: unknown }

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

// What the new version may do that this one may not. Chrome does not ask about it for a loaded folder, so Nostru does.
export function asksMore(next: Manifest, now: Manifest): string[] {
  const list = (value: unknown) => (Array.isArray(value) ? value.filter((v): v is string => typeof v === 'string') : []);
  // Where a script runs by itself, and which sites or extensions may send Nostru messages
  const scripts = (from: Manifest) => (Array.isArray(from.content_scripts) ? from.content_scripts : []).flatMap(script => list((script as { matches?: unknown } | null)?.matches)).map(site => `a script on ${site}`);
  const callers = (from: Manifest) => {
    const { matches, ids } = (from.externally_connectable ?? {}) as { matches?: unknown; ids?: unknown };
    return [...list(matches), ...list(ids)].map(who => `messages from ${who}`);
  };
  const extra = (of: (from: Manifest) => string[]) => { const before = of(now); return [...new Set(of(next))].filter(one => !before.includes(one)); };
  const others = ([['web_accessible_resources', 'files that websites can open'], ['sandbox', 'pages with looser rules'], ['update_url', 'updates from another place']] as const)
    .filter(([key]) => next[key] !== undefined && JSON.stringify(next[key]) !== JSON.stringify(now[key])).map(([, what]) => what);
  const have = new Set([...list(now.permissions), ...list(now.host_permissions)]);
  const covered = (permission: string) => have.has(permission) || (permission.startsWith('https://') && have.has('https://*/*'));
  return [...[...list(next.permissions), ...list(next.host_permissions)].filter(permission => !covered(permission)), ...extra(scripts), ...extra(callers), ...others];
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
