import { bech32 } from '@scure/base';
import { reach } from '../access';

export interface LnurlPayParams {
  callback: string;
  minSendable: number;
  maxSendable: number;
  allowsNostr: boolean;
  nostrPubkey?: string;
}

export function lud16ToUrl(lud16: string): string {
  const at = lud16.lastIndexOf('@');
  const name = lud16.slice(0, at);
  const domain = lud16.slice(at + 1);
  return `https://${domain}/.well-known/lnurlp/${name}`;
}

// The coded form of the address (LUD-01), which a zap request names
export const lnurlOf = (lud16: string): string => bech32.encode('lnurl', bech32.toWords(new TextEncoder().encode(lud16ToUrl(lud16.toLowerCase()))), 1000);

const WAIT_MS = 20_000;

// What their service says stands in Nostru, so it is short and bears their name
function saidBy(reason: unknown): Error {
  const words = String(reason ?? '').replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u2028-\u202e\u2060-\u2069\ufeff]+/g, ' ').replace(/\s+/g, ' ').trim();
  return new Error(words ? `Their Lightning service says: ${words.slice(0, 150)}${words.length > 150 ? '...' : ''}` : 'Their Lightning service said no.');
}

// Somebody else's server, which could also hold its answer back for an hour
async function ask(get: typeof fetch | typeof reach, url: string): Promise<{ ok: boolean; status: number; data: Record<string, unknown> }> {
  try {
    const resp = await get(url, { signal: AbortSignal.timeout(WAIT_MS) });
    return { ok: resp.ok, status: resp.status, data: resp.ok ? await resp.json() as Record<string, unknown> : {} };
  } catch (err) {
    if (err instanceof Error && err.name === 'TimeoutError') throw new Error('Their Lightning service did not answer in time. Nothing was paid.');
    throw err;
  }
}

// What a wallet scans to pay a Lightning address, null for something that is not one. Older wallets know only the coded form (LUD-01).
export function lightningCode(lud16: string): string | null {
  if (!/^[a-z0-9_.+-]+@[a-z0-9.-]+\.[a-z0-9-]+$/i.test(lud16)) return null;
  return `lightning:${lnurlOf(lud16)}`.toUpperCase();
}

export function buildCallbackUrl(callback: string, amountMsats: number, zapRequest?: string): string {
  const url = new URL(callback);
  if (url.protocol !== 'https:') throw new Error('This Lightning address does not use a safe connection.'); // others could swap the invoice on the way
  url.searchParams.set('amount', String(amountMsats));
  if (zapRequest) url.searchParams.set('nostr', zapRequest);
  // A space as %20 and not as a plus: a service that keeps the plus finds the signature wrong, and sends no receipt
  url.search = url.search.replace(/\+/g, '%20');
  return url.toString();
}

// `waited`: the user is waiting for it, so Nostru may ask for access to a server that does not answer
export async function resolveLud16(lud16: string, waited = false): Promise<LnurlPayParams> {
  const { ok, status, data } = await ask(waited ? reach : fetch, lud16ToUrl(lud16));
  if (!ok) throw new Error(`LNURL fetch failed: ${status}`);
  if (data['status'] === 'ERROR') throw saidBy(data['reason']);
  return {
    callback: data['callback'] as string,
    minSendable: data['minSendable'] as number,
    maxSendable: data['maxSendable'] as number,
    allowsNostr: Boolean(data['allowsNostr']),
    nostrPubkey: data['nostrPubkey'] as string | undefined,
  };
}

export interface AskedInvoice {
  code: string;
  verify: string | null; // where the service says whether it was paid (LUD-21), when it does
}

export async function fetchInvoice(callback: string, amountMsats: number, zapRequest?: string): Promise<AskedInvoice> {
  const url = buildCallbackUrl(callback, amountMsats, zapRequest);
  const { ok, status, data } = await ask(reach, url);
  if (!ok) throw new Error(`Invoice fetch failed: ${status}`);
  if (data['status'] === 'ERROR') throw saidBy(data['reason']);
  const pr = data['pr'];
  if (typeof pr !== 'string') throw new Error('No invoice in response');
  const verify = data['verify'];
  return { code: pr, verify: typeof verify === 'string' && verify.startsWith('https://') ? verify : null };
}

// False also when the service does not answer: then it is asked again
export async function isSettled(verify: string, code: string): Promise<boolean> {
  try {
    const resp = await fetch(verify, { credentials: 'omit', cache: 'no-store' });
    const data = await resp.json() as Record<string, unknown>;
    const same = typeof data['pr'] !== 'string' || data['pr'].toLowerCase() === code.toLowerCase();
    return resp.ok && data['settled'] === true && same;
  } catch {
    return false;
  }
}
