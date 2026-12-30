import type NDK from '@nostr-dev-kit/ndk';
import { NDKEvent } from '@nostr-dev-kit/ndk';
import { safeUrl } from '../events/media';
import type { EventTemplate, NostrEvent } from 'nostr-tools';
import type { Bytes, PictureType } from './clean';
import type { Picture } from './prepare';

export const SERVERS_KIND = 10063;
export const MAX_SERVERS = 5;
export const DEFAULT_SERVERS = ['https://blossom.primal.net', 'https://blossom.band'];
export const MORE_SERVERS = ['https://blossom.nostr.build'];
// Encrypted files look like nothing that a server knows, and those above take only pictures and videos.
export const FILE_SERVERS = ['https://nostr.download', 'https://blossom.ditto.pub', 'https://blossom.yakihonne.com', 'https://blossom.data.haus'];
const ONLY_MEDIA = [...DEFAULT_SERVERS, ...MORE_SERVERS, 'https://cdn.nostrcheck.me', 'https://blossom.azzamo.media', 'https://blossom.azzamo.net'];

// Where files of private messages go, in the order in which Nostru asks: what the user chose, unless it surely refuses them
export const serversForFiles = (chosen: string[]): string[] => [...new Set([...chosen.filter(url => !ONLY_MEDIA.includes(url)), ...FILE_SERVERS])];

const UPLOAD_MS = 120_000;
const OTHERS_MS = 15_000; // once one server has the picture, the post does not wait long for the others
const ENDINGS: Partial<Record<PictureType, string>> = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/gif': 'gif', 'image/webp': 'webp' };

// Only a real address on the internet, and only its server part
export function safeServer(written: string): string | null {
  const value = written.trim();
  const url = safeUrl(/^[a-z]+:\/\//i.test(value) ? value : `https://${value}`);
  if (!url) return null;
  const { hostname, origin } = new URL(url);
  if (!/\.[a-z][a-z0-9-]*[a-z0-9]$/.test(hostname) || /\.(local|localhost|internal|onion)$/.test(hostname)) return null;
  return origin;
}

export function serversIn(tags: string[][]): string[] {
  const urls = tags.filter(t => t[0] === 'server').flatMap(t => safeServer(t[1] ?? '') ?? []);
  return [...new Set(urls)].slice(0, MAX_SERVERS);
}

export const serverName = (url: string) => new URL(url).hostname;

// Servers read this as one of two kinds of base64. Without the signs > ? ~ and with a length that needs no filling
// at the end, both kinds are the same, so every server can read it.
export function authHeader(event: object): string {
  const json = JSON.stringify(event);
  return `Nostr ${btoa(json.padEnd(Math.ceil(json.length / 3) * 3, ' '))}`;
}

function refusal(status: number, what: string): string {
  if (status === 401 || status === 403) return 'does not take files from your account';
  if (status === 402) return 'wants to be paid';
  if (status === 413) return `finds the ${what} too large`;
  if (status === 415) return `does not take this kind of ${what}`;
  if (status === 429) return 'had too many uploads from you, try later';
  return `answered with error ${status}`;
}

type Outcome = { url: string } | { why: string; unknown?: boolean }; // unknown: it wants to know who sends it

async function uploadTo(server: string, picture: FileToKeep, authorization: string, what: string): Promise<Outcome> {
  try {
    const answer = await fetch(`${server}/upload`, {
      method: 'PUT',
      body: picture.bytes,
      headers: { 'Content-Type': picture.type, 'X-SHA-256': picture.hash, Authorization: authorization },
      credentials: 'omit',
      referrerPolicy: 'no-referrer',
      redirect: 'error',
      signal: AbortSignal.timeout(UPLOAD_MS),
    });
    if (!answer.ok) return { why: refusal(answer.status, what), unknown: answer.status === 401 || answer.status === 403 };
    const saved = await answer.json().catch(() => null) as { url?: unknown; sha256?: unknown } | null;
    if (saved?.sha256 !== picture.hash) return { why: `changed the ${what}` };
    const url = safeUrl(typeof saved.url === 'string' ? saved.url : undefined);
    // Every server also gives the file by its hash, so an odd answer is no reason to lose it
    return { url: url && new URL(url).pathname.includes(picture.hash) ? url : `${server}/${picture.hash}.${ENDINGS[picture.type as PictureType] ?? 'bin'}` };
  } catch {
    return { why: 'did not answer' };
  }
}

export interface Upload {
  urls: string[]; // in the order of the servers
  failed: string[]; // a line for each server that does not have it
}

export class NoServerError extends Error {
  // `asksWho`: the servers that take files only from people they know
  constructor(message: string, readonly failed: string[] = [], readonly asksWho: string[] = []) { super(message); }
}

type FileToKeep = { bytes: Bytes; type: string; hash: string };
export type SignUpload = (event: EventTemplate) => Promise<NostrEvent>;

export const signUploadWith = (ndk: NDK): SignUpload => async template => {
  const event = new NDKEvent(ndk, template);
  await event.sign();
  return event.rawEvent() as NostrEvent;
};

export const uploadPicture = (ndk: NDK, picture: Picture, servers: string[]) => uploadBlob(picture, servers, signUploadWith(ndk), 'picture');

// Sends the file to every server. One that takes it is enough.
export async function uploadBlob(picture: FileToKeep, servers: string[], sign: SignUpload, what: 'picture' | 'file'): Promise<Upload> {
  const now = Math.floor(Date.now() / 1000);
  const event = await sign({
    kind: 24242,
    content: `Upload a ${what}`,
    created_at: now - 30, // servers refuse a time that is not past yet, and clocks differ
    tags: [['t', 'upload'], ['x', picture.hash], ['expiration', String(now + 15 * 60)], ...servers.map(s => ['server', serverName(s)])],
  });
  const authorization = authHeader(event);

  const outcomes = new Map<string, Outcome>();
  await new Promise<void>(resolve => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    for (const server of servers) {
      void uploadTo(server, picture, authorization, what).then(outcome => {
        outcomes.set(server, outcome);
        if (outcomes.size === servers.length) { clearTimeout(timer); resolve(); }
        else if ('url' in outcome && !timer) timer = setTimeout(resolve, OTHERS_MS);
      });
    }
    if (servers.length === 0) resolve();
  });

  const result: Upload = { urls: [], failed: [] };
  for (const server of servers) {
    const outcome = outcomes.get(server) ?? { why: 'is too slow' };
    if ('url' in outcome) result.urls.push(outcome.url);
    else result.failed.push(`${serverName(server)} ${outcome.why}`);
  }
  if (result.urls.length === 0) {
    if (!servers.length) throw new NoServerError('Choose a server for pictures in Settings first.');
    const asksWho = servers.filter(server => { const outcome = outcomes.get(server); return outcome && 'unknown' in outcome && outcome.unknown; });
    throw new NoServerError(`No server took the ${what}: ${result.failed.join(', ')}.`, result.failed, asksWho);
  }
  return result;
}

const oneLine = (text: string) => text.trim().replace(/\s+/g, ' ');

// NIP-92: what the post says about the file, for apps and for people who cannot see it
export function pictureTag(picture: Picture, urls: string[], alt: string): string[] {
  const [url, ...copies] = urls;
  const words = oneLine(alt);
  return [
    'imeta', `url ${url}`, `m ${picture.type}`, `x ${picture.hash}`, `dim ${picture.width}x${picture.height}`, `size ${picture.bytes.length}`,
    ...(words ? [`alt ${words}`] : []), ...copies.map(copy => `fallback ${copy}`),
  ];
}

// `descriptions` are the ones that everyone should read in the post, above the address of the source when it ends with it
export function withPictures(text: string, urls: string[], descriptions: string[] = [], source: string | null = null): string {
  const words = [...new Set(descriptions.map(oneLine))].filter(line => line && !text.split('\n').some(own => oneLine(own) === line)).join('\n');
  const written = text.trim();
  const ending = source && (written === source || written.endsWith(`\n${source}`)) ? source : '';
  const own = ending ? written.slice(0, -ending.length).trim() : written;
  return [own, words, ending, urls.join('\n')].filter(Boolean).join('\n\n');
}
