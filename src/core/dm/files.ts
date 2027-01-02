import { finalizeEvent, generateSecretKey } from 'nostr-tools';
import { bytesToHex, hexToBytes } from '@noble/hashes/utils.js';
import { safeUrl } from '../events/media';
import { NoServerError, serversForFiles, uploadBlob, type SignUpload } from '../media/blossom';
import type { Bytes } from '../media/clean';
import { sha256 } from '../media/prepare';
import { checkPlace } from '../relays/safe';
import { showsHere } from './kinds';
import type { SentFile } from './types';

// Files in private messages (NIP-17, kind 15). The server gets only encrypted bytes; what opens them travels inside the message.

export const MAX_FILE = 20 * 1024 * 1024; // what free servers take
const MAX_OPEN = 100 * 1024 * 1024;       // others may send from better servers
const OPEN_MS = 120_000;

const code = (bytes: Uint8Array) => bytesToHex(bytes);

// Some apps write these in hex, others in base64
function decode(text: string | undefined): Uint8Array | null {
  if (!text) return null;
  if (/^(?:[0-9a-f]{2})+$/i.test(text)) return hexToBytes(text.toLowerCase());
  try {
    return Uint8Array.from(atob(text.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
  } catch {
    return null;
  }
}

export function fileTags(file: SentFile): string[][] {
  return [
    ['file-type', file.type],
    ['encryption-algorithm', 'aes-gcm'],
    ['decryption-key', file.key],
    ['decryption-nonce', file.nonce],
    ...(file.hash ? [['x', file.hash]] : []),
    ...(file.size ? [['size', String(file.size)]] : []),
    ...(file.width && file.height ? [['dim', `${file.width}x${file.height}`]] : []),
    ...(file.name ? [['name', file.name]] : []),
    ...file.urls.slice(1).map(url => ['fallback', url]),
  ];
}

// null: nothing that Nostru can open
export function readFile({ content, tags }: { content: string; tags: string[][] }): SentFile | null {
  const tag = (name: string) => tags.find(t => t[0] === name)?.[1];
  const urls = [content.trim(), ...tags.filter(t => t[0] === 'fallback').map(t => t[1])].flatMap(url => safeUrl(url) ?? []).slice(0, 5);
  const key = decode(tag('decryption-key'));
  const nonce = decode(tag('decryption-nonce'));
  if (!urls.length || !key || ![16, 24, 32].includes(key.length) || !nonce?.length || tag('encryption-algorithm')?.toLowerCase() !== 'aes-gcm') return null;
  const [, width, height] = /^(\d{1,5})x(\d{1,5})$/.exec(tag('dim') ?? '') ?? [];
  const hash = tag('x')?.toLowerCase();
  const size = Number(tag('size'));
  const type = tag('file-type')?.toLowerCase() ?? '';
  const name = safeName(tag('name'));
  return {
    urls,
    type: /^[a-z]+\/[a-z0-9.+-]+$/.test(type) ? type : 'application/octet-stream',
    key: code(key),
    nonce: code(nonce),
    ...(hash && /^[0-9a-f]{64}$/.test(hash) ? { hash } : {}),
    ...(size > 0 && Number.isSafeInteger(size) ? { size } : {}),
    ...(Number(width) && Number(height) ? { width: Number(width), height: Number(height) } : {}),
    ...(name ? { name } : {}),
  };
}

// The name comes from someone else and becomes a name on the disk
export function safeName(name: string | undefined): string {
  // eslint-disable-next-line no-control-regex
  return (name ?? '').replace(/[\u0000-\u001f\u007f\u200e\u200f\u202a-\u202e\u2066-\u2069]/g, '').replace(/[\\/:*?"<>|]/g, '_').replace(/^[.\s]+/, '').trim().slice(-100);
}

const lock = (key: Uint8Array, use: 'encrypt' | 'decrypt') => crypto.subtle.importKey('raw', key as Bytes, 'AES-GCM', false, [use]);

export async function lockFile(bytes: Bytes): Promise<{ locked: Bytes; key: string; nonce: string; hash: string }> {
  const key = crypto.getRandomValues(new Uint8Array(32));
  const nonce = crypto.getRandomValues(new Uint8Array(12));
  const locked = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv: nonce }, await lock(key, 'encrypt'), bytes));
  return { locked, key: code(key), nonce: code(nonce), hash: await sha256(locked) };
}

export async function unlockFile(locked: Bytes, key: string, nonce: string): Promise<Bytes> {
  return new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: hexToBytes(nonce) as Bytes }, await lock(hexToBytes(key), 'decrypt'), locked));
}

export interface FileToSend { bytes: Bytes; type: string; width?: number; height?: number; name?: string }

const AT_ONCE = 2; // two copies are enough, and fewer servers learn that there is a file

// Every file goes out under a key that was made for it alone, so that the server does not learn who sent it.
// Only when no server takes it that way, those that want to know the sender get asked again with the account's own key.
export async function uploadFile({ bytes, ...about }: FileToSend, servers: string[], signAsMe: SignUpload): Promise<SentFile> {
  const { locked, hash, ...keys } = await lockFile(bytes);
  const blob = { bytes: locked, type: 'application/octet-stream', hash };
  const once = generateSecretKey();
  const order = serversForFiles(servers);
  const failed: string[] = [];
  const asksWho: string[] = [];
  const tryAt = async (some: string[], sign: SignUpload) => {
    try {
      return (await uploadBlob(blob, some, sign, 'file')).urls;
    } catch (e) {
      if (!(e instanceof NoServerError)) throw e;
      failed.push(...e.failed);
      asksWho.push(...e.asksWho);
      return [];
    }
  };
  let urls: string[] = [];
  for (let i = 0; i < order.length && !urls.length; i += AT_ONCE) urls = await tryAt(order.slice(i, i + AT_ONCE), async event => finalizeEvent(event, once));
  if (!urls.length && asksWho.length) urls = await tryAt([...asksWho], signAsMe);
  if (!urls.length) throw new Error(`No server took the file: ${[...new Set(failed)].join(', ')}.`);
  return { ...about, ...keys, urls, hash, size: locked.length };
}

async function download(url: string): Promise<Bytes> {
  const answer = checkPlace(await fetch(url, { credentials: 'omit', referrerPolicy: 'no-referrer', signal: AbortSignal.timeout(OPEN_MS) }));
  if (!answer.ok || !answer.body) throw new Error('gone');
  const parts: Uint8Array[] = [];
  let size = 0;
  const reader = answer.body.getReader();
  for (let part = await reader.read(); !part.done; part = await reader.read()) {
    size += part.value.length;
    if (size > MAX_OPEN) { await reader.cancel(); throw new Error('too large'); }
    parts.push(part.value);
  }
  const all = new Uint8Array(size);
  let at = 0;
  for (const part of parts) { all.set(part, at); at += part.length; }
  return all;
}

export async function openFile(file: SentFile): Promise<Blob> {
  let why = 'The file is no longer on its server.';
  for (const url of file.urls) {
    try {
      const locked = await download(url);
      if (file.hash && await sha256(locked) !== file.hash) { why = 'The server gave another file.'; continue; }
      const plain = await unlockFile(locked, file.key, file.nonce);
      return new Blob([plain], { type: showsHere(file.type) ? file.type : 'application/octet-stream' }); // a web page must not open as one of Nostru's own
    } catch (e) {
      if (e instanceof Error && e.message === 'too large') why = 'This file is too large for Nostru.';
      else if (e instanceof DOMException && e.name === 'OperationError') why = 'The file could not be decrypted.';
    }
  }
  throw new Error(why);
}
