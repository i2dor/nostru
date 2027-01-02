import type NDK from '@nostr-dev-kit/ndk';
import { NDKEvent } from '@nostr-dev-kit/ndk';
import { safeUrl } from '../events/media';
import type { EventTemplate, NostrEvent } from 'nostr-tools';
import type { Bytes } from './clean';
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
const ENDINGS: Record<string, string> = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/gif': 'gif', 'image/webp': 'webp', 'video/mp4': 'mp4', 'video/quicktime': 'mov', 'video/webm': 'webm', 'audio/mp4': 'm4a', 'audio/webm': 'webm' };

// Only a real address on the internet, and only its server part
export function safeServer(written: string): string | null {
  const value = written.trim();
  const url = safeUrl(/^[a-z]+:\/\//i.test(value) ? value : `https://${value}`);
  if (!url) return null;
  return new URL(url).origin;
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

const MIRROR_MS = 45_000;
export const VIDEO_SECONDS = 60 * 60; // how long a video may take to begin
const SLOWEST = 50 * 1024; // bytes a second; a connection that is slower than this does not get a video through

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
    const url = addressIn(await answer.json().catch(() => null), server, picture);
    return url ? { url } : { why: `changed the ${what}` };
  } catch {
    return { why: 'did not answer' };
  }
}

interface Sending { onProgress: (part: number) => void; signal: AbortSignal }

// A video takes its time, and fetch does not say how much of it is there
function send(url: string, file: FileToKeep, authorization: string, { onProgress, signal }: Sending): Promise<{ status: number; answer: unknown }> {
  return new Promise((resolve, reject) => {
    const call = new XMLHttpRequest();
    call.open('PUT', url);
    call.responseType = 'json';
    call.timeout = Math.max(UPLOAD_MS, (file.bytes.length / SLOWEST) * 1000);
    for (const [name, value] of Object.entries({ 'Content-Type': file.type, 'X-SHA-256': file.hash, Authorization: authorization })) call.setRequestHeader(name, value);
    call.upload.onprogress = e => { if (e.total) onProgress(e.loaded / e.total); };
    call.onload = () => resolve({ status: call.status, answer: call.response });
    call.onerror = call.ontimeout = call.onabort = () => reject(new Error('did not answer'));
    signal.addEventListener('abort', () => call.abort(), { once: true });
    call.send(file.bytes);
  });
}

export class Stopped extends Error { constructor() { super('Stopped. Nothing was posted.'); } }

const addressIn = (answer: unknown, server: string, { hash, type }: FileToKeep): string | null => {
  const saved = answer as { url?: unknown; sha256?: unknown } | null;
  if (saved?.sha256 !== hash) return null;
  const url = safeUrl(typeof saved.url === 'string' ? saved.url : undefined);
  // Every server also gives the file by its hash, so an odd answer is no reason to lose it
  return url && new URL(url).pathname.includes(hash) ? url : `${server}/${hash}.${ENDINGS[type] ?? 'bin'}`;
};

// A video goes up once, to the first server that takes it. The others are asked to copy it from there (BUD-04), which
// costs the user nothing. Not every server can, and one is enough.
export const uploadVideo = async (ndk: NDK, video: Picture, servers: string[], sending: Sending): Promise<Upload> =>
  sendVideo(video, servers, await permission(video, servers, signUploadWith(ndk), 'video', VIDEO_SECONDS), sending);

export async function sendVideo(video: FileToKeep, servers: string[], authorization: string, sending: Sending): Promise<Upload> {
  const failed: string[] = [], asksWho: string[] = [];
  for (const server of servers) {
    let why = 'did not answer';
    try {
      const { status, answer } = await send(`${server}/upload`, video, authorization, sending);
      const url = status >= 200 && status < 300 ? addressIn(answer, server, video) : null;
      if (url) {
        const copies = await Promise.all(servers.filter(s => s !== server).map(other => mirror(other, url, video, authorization)));
        return { urls: [url, ...copies.filter(copy => copy !== null)], failed: [] };
      }
      why = status >= 200 && status < 300 ? 'changed the video' : refusal(status, 'video');
      if (status === 401 || status === 403) asksWho.push(server);
    } catch { /* the next one */ }
    if (sending.signal.aborted) throw new Stopped();
    failed.push(`${serverName(server)} ${why}`);
  }
  if (!servers.length) throw new NoServerError('Choose a server for pictures in Settings first.');
  throw new NoServerError(`No server took the video: ${failed.join(', ')}.`, failed, asksWho);
}

async function mirror(server: string, url: string, video: FileToKeep, authorization: string): Promise<string | null> {
  try {
    const answer = await fetch(`${server}/mirror`, {
      method: 'PUT',
      body: JSON.stringify({ url }),
      headers: { 'Content-Type': 'application/json', Authorization: authorization },
      credentials: 'omit',
      referrerPolicy: 'no-referrer',
      redirect: 'error',
      signal: AbortSignal.timeout(MIRROR_MS),
    });
    return answer.ok ? addressIn(await answer.json(), server, video) : null;
  } catch {
    return null;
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

export type FileToKeep = { bytes: Bytes; type: string; hash: string };
export type SignUpload = (event: EventTemplate) => Promise<NostrEvent>;

export const signUploadWith = (ndk: NDK): SignUpload => async template => {
  const event = new NDKEvent(ndk, template);
  await event.sign();
  return event.rawEvent() as NostrEvent;
};

export const uploadPicture = (ndk: NDK, picture: Picture, servers: string[]) => uploadBlob(picture, servers, signUploadWith(ndk), 'picture');

// Where a voice goes when the user's own servers do not want it
export const voiceServers = (servers: string[]): string[] => FILE_SERVERS.filter(server => !servers.includes(server)).slice(0, 2);

// Many of the usual servers take only pictures and videos. When none of the user's takes a voice, one of those that take any file does.
export async function uploadVoice(ndk: NDK, voice: Picture, servers: string[]): Promise<Upload> {
  const sign = signUploadWith(ndk);
  try {
    return await uploadBlob(voice, servers, sign, 'recording');
  } catch (e) {
    const others = voiceServers(servers);
    if (!(e instanceof NoServerError) || !servers.length || !others.length) throw e;
    return uploadBlob(voice, others, sign, 'recording');
  }
}

// What lets this one file onto these servers, and nothing else
export async function permission(file: FileToKeep, servers: string[], sign: SignUpload, what: string, seconds: number): Promise<string> {
  const now = Math.floor(Date.now() / 1000);
  return authHeader(await sign({
    kind: 24242,
    content: `Upload a ${what}`,
    created_at: now - 30, // servers refuse a time that is not past yet, and clocks differ
    tags: [['t', 'upload'], ['x', file.hash], ['expiration', String(now + seconds)], ...servers.map(s => ['server', serverName(s)])],
  }));
}

// Sends the file to every server. One that takes it is enough.
export const uploadBlob = async (picture: FileToKeep, servers: string[], sign: SignUpload, what: 'picture' | 'file' | 'recording'): Promise<Upload> =>
  sendBlob(picture, servers, await permission(picture, servers, sign, what, 15 * 60), what);

export async function sendBlob(picture: FileToKeep, servers: string[], authorization: string, what: 'picture' | 'file' | 'recording'): Promise<Upload> {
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

// NIP-92: what the post says about the file, for apps and for people who cannot see it. posters: of a video
export function pictureTag(picture: Picture, urls: string[], alt: string, posters: string[] = []): string[] {
  const [url, ...copies] = urls;
  const words = oneLine(alt);
  return [
    'imeta', `url ${url}`, `m ${picture.type}`, `x ${picture.hash}`, ...(picture.width ? [`dim ${picture.width}x${picture.height}`] : []), `size ${picture.bytes.length}`,
    ...(picture.seconds ? [`duration ${Math.round(picture.seconds * 10) / 10}`] : []), ...(picture.waveform ? [`waveform ${picture.waveform.join(' ')}`] : []), ...posters.map(poster => `image ${poster}`),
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
