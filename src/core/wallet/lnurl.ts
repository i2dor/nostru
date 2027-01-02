import { bech32 } from '@scure/base';
import { reach } from '../access';
import { checkPlace, isPublicHost, publicAddress } from '../relays/safe';

export interface LnurlPayParams {
  callback: string;
  minSendable: number;
  maxSendable: number;
  allowsNostr: boolean;
  nostrPubkey?: string;
  metadata?: string; // what they say about the payment, as they wrote it
}

// name@domain and nothing else. Anyone can write anything into a profile, and Nostru asks the address that it gives.
const ADDRESS = /^([a-z0-9_.+-]+)@([a-z0-9.-]+)$/i;
const partsOf = (lud16: string): [string, string] | null => {
  const [, name, domain] = ADDRESS.exec(lud16.trim()) ?? [];
  return name && /[^.]/.test(name) && isPublicHost(domain) ? [name, domain] : null;
};

export function lud16ToUrl(lud16: string): string {
  const parts = partsOf(lud16);
  if (!parts) throw new Error('Their Lightning address is not written as it should be.');
  return `https://${parts[1]}/.well-known/lnurlp/${parts[0]}`;
}

const isCoded = (address: string) => /^(?:lightning:)?lnurl1[a-z0-9]+$/i.test(address.trim());

// The page of an address, also of one in the coded form (LUD-01), which some older profiles have as lud06
export function payPage(address: string): string {
  if (!isCoded(address)) return lud16ToUrl(address);
  try {
    const code = address.trim().toLowerCase().replace(/^lightning:/, '') as `lnurl1${string}`;
    const page = publicAddress(new TextDecoder().decode(bech32.fromWords(bech32.decode(code, 2000).words)));
    if (page) return page;
  } catch { /* said below */ }
  throw new Error('Their Lightning address is not written as it should be.');
}

// The coded form of the address (LUD-01), which a zap request names
export const lnurlOf = (address: string): string => (isCoded(address) ? address.trim().toLowerCase().replace(/^lightning:/, '') : bech32.encode('lnurl', bech32.toWords(new TextEncoder().encode(lud16ToUrl(address.toLowerCase()))), 1000));

const WAIT_MS = 20_000;

// What their service says stands in Nostru, so it is short and bears their name
function saidBy(reason: unknown): Error {
  const words = String(reason ?? '').replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u2028-\u202e\u2060-\u2069\ufeff]+/g, ' ').replace(/\s+/g, ' ').trim();
  return new Error(words ? `Their Lightning service says: ${words.slice(0, 150)}${words.length > 150 ? '...' : ''}` : 'Their Lightning service said no.');
}

// Somebody else's server, which could also hold its answer back for an hour
async function ask(get: typeof fetch | typeof reach, url: string): Promise<{ ok: boolean; status: number; data: Record<string, unknown> }> {
  try {
    const resp = checkPlace(await get(url, { signal: AbortSignal.timeout(WAIT_MS) }));
    return { ok: resp.ok, status: resp.status, data: resp.ok ? await resp.json() as Record<string, unknown> : {} };
  } catch (err) {
    if (err instanceof Error && err.name === 'TimeoutError') throw new Error('Their Lightning service did not answer in time. Nothing was paid.');
    throw err;
  }
}

// What a wallet scans to pay a Lightning address, null for something that is not one. Older wallets know only the coded form (LUD-01).
export function lightningCode(lud16: string): string | null {
  if (!partsOf(lud16)) return null;
  return `lightning:${lnurlOf(lud16)}`.toUpperCase();
}

export function buildCallbackUrl(callback: string, amountMsats: number, zapRequest?: string): string {
  const url = new URL(callback);
  url.username = url.password = '';
  if (url.protocol !== 'https:') throw new Error('This Lightning address does not use a safe connection.'); // others could swap the invoice on the way
  if (!isPublicHost(url.hostname)) throw new Error('This Lightning address leads to a place that is not on the internet.');
  url.searchParams.set('amount', String(amountMsats));
  if (zapRequest) url.searchParams.set('nostr', zapRequest);
  // A space as %20 and not as a plus: a service that keeps the plus finds the signature wrong, and sends no receipt
  url.search = url.search.replace(/\+/g, '%20');
  return url.toString();
}

// `waited`: the user is waiting for it, so Nostru may ask for access to a server that does not answer
export async function resolveLud16(lud16: string, waited = false): Promise<LnurlPayParams> {
  const { ok, status, data } = await ask(waited ? reach : fetch, payPage(lud16));
  if (!ok) throw new Error(`LNURL fetch failed: ${status}`);
  if (data['status'] === 'ERROR') throw saidBy(data['reason']);
  // Some services write the number as text
  const limit = (value: unknown): number => {
    const said = typeof value === 'string' && /^\d{1,15}$/.test(value) ? Number(value) : value;
    if (typeof said !== 'number' || !(said >= 0 && said <= Number.MAX_SAFE_INTEGER)) throw new Error('Their Lightning service did not say how much it takes.');
    return said;
  };
  return {
    callback: data['callback'] as string,
    minSendable: limit(data['minSendable']),
    maxSendable: limit(data['maxSendable']),
    allowsNostr: Boolean(data['allowsNostr']),
    nostrPubkey: typeof data['nostrPubkey'] === 'string' && /^[0-9a-f]{64}$/i.test(data['nostrPubkey']) ? data['nostrPubkey'].toLowerCase() : undefined,
    ...(typeof data['metadata'] === 'string' ? { metadata: data['metadata'] } : {}),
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
  return { code: pr, verify: publicAddress(data['verify']) };
}

// False also when the service does not answer: then it is asked again
export async function isSettled(verify: string, code: string): Promise<boolean> {
  try {
    const resp = checkPlace(await fetch(verify, { credentials: 'omit', cache: 'no-store' }));
    const data = await resp.json() as Record<string, unknown>;
    const same = typeof data['pr'] !== 'string' || data['pr'].toLowerCase() === code.toLowerCase();
    return resp.ok && data['settled'] === true && same;
  } catch {
    return false;
  }
}
