import type NDK from '@nostr-dev-kit/ndk';
import { NDKEvent } from '@nostr-dev-kit/ndk';

const BASE = 'https://nostru.net';
const NETWORK_ERR = 'Could not reach nostru.net. Try again.';

export class NostruNetError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'NostruNetError';
  }
}

export class PubkeyTakenError extends NostruNetError {
  readonly owned: string;
  constructor(owned: string) {
    super(`This account already has ${owned}@nostru.net`);
    this.name = 'PubkeyTakenError';
    this.owned = owned;
  }
}

export class NotOwnerError extends NostruNetError {
  constructor() {
    super('This name belongs to a different key');
    this.name = 'NotOwnerError';
  }
}

async function sha256hex(text: string): Promise<string> {
  const bytes = new TextEncoder().encode(text);
  const buf = await crypto.subtle.digest('SHA-256', bytes);
  return [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, '0')).join('');
}

async function buildAuth(ndk: NDK, url: string, method: string, body: string, pubkey: string): Promise<string> {
  const hash = await sha256hex(body);
  const event = new NDKEvent(ndk, {
    kind: 27235,
    content: '',
    tags: [['u', url], ['method', method], ['payload', hash]],
  });
  await event.sign();
  if (event.pubkey !== pubkey) throw new NostruNetError('Signed with the wrong key');
  return 'Nostr ' + btoa(JSON.stringify(event.rawEvent()));
}

async function fetchJson(url: string, init?: RequestInit): Promise<[Response, unknown]> {
  let r: Response;
  try { r = await fetch(url, init); } catch { throw new NostruNetError(NETWORK_ERR); }
  let body: unknown;
  try { body = await r.json(); } catch { throw new NostruNetError(NETWORK_ERR); }
  return [r, body];
}

export async function checkName(name: string): Promise<{ available: boolean; name: string }> {
  const [r, d] = await fetchJson(`${BASE}/check?name=${encodeURIComponent(name)}`);
  if (!r.ok) throw new NostruNetError(NETWORK_ERR);
  return d as { available: boolean; name: string };
}

export async function claimName(ndk: NDK, name: string, pubkey: string): Promise<void> {
  const url = `${BASE}/claim`;
  const body = JSON.stringify({ name, pubkey });
  const auth = await buildAuth(ndk, url, 'POST', body, pubkey);
  const [r, d] = await fetchJson(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: auth },
    body,
  });
  if (r.ok) return;
  const err = d as { error?: string; code?: string; owned?: string };
  if (err.code === 'pubkey_taken' && typeof err.owned === 'string') throw new PubkeyTakenError(err.owned);
  throw new NostruNetError(err.error ?? 'Claim failed');
}

export async function releaseName(ndk: NDK, name: string, pubkey: string): Promise<void> {
  const url = `${BASE}/claim`;
  const body = JSON.stringify({ name, pubkey });
  const auth = await buildAuth(ndk, url, 'DELETE', body, pubkey);
  const [r, d] = await fetchJson(url, {
    method: 'DELETE',
    headers: { 'Content-Type': 'application/json', Authorization: auth },
    body,
  });
  if (r.ok) return;
  const err = d as { error?: string; code?: string };
  if (err.code === 'not_owner') throw new NotOwnerError();
  throw new NostruNetError(err.error ?? 'Release failed');
}
