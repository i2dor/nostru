import { isPublicHost } from '../relays/safe';

const cache = new Map<string, Promise<boolean>>();
const KEPT = 2000;
const WAIT_MS = 8000;
const LONGEST = 2_000_000; // characters of an answer; a server may put all its names in it

// name@domain and nothing else: whatever stands around it would be shown as part of the address
const ADDRESS = /^([a-z0-9._-]{1,64})@((?:[a-z0-9-]{1,63}\.){1,8}[a-z][a-z0-9-]{1,62})$/i;
export const isNip05 = (identifier: string): boolean => ADDRESS.test(identifier);

async function ask(identifier: string, pubkey: string): Promise<boolean> {
  const [, name, domain] = ADDRESS.exec(identifier) ?? [];
  if (!name || !domain || !isPublicHost(domain)) return false;
  try {
    const url = `https://${domain}/.well-known/nostr.json?name=${encodeURIComponent(name)}`;
    const res = await fetch(url, { redirect: 'error', credentials: 'omit', signal: AbortSignal.timeout(WAIT_MS) }); // NIP-05: no redirects
    if (!res.ok) return false;
    const text = await res.text();
    if (text.length > LONGEST) return false;
    const { names } = JSON.parse(text) as { names?: Record<string, unknown> };
    return typeof names === 'object' && names !== null && Object.hasOwn(names, name) && names[name] === pubkey;
  } catch {
    return false;
  }
}

export function verifyNip05(identifier: string, pubkey: string): Promise<boolean> {
  const key = `${identifier}:${pubkey}`;
  const known = cache.get(key);
  if (known) return known;
  const asked = ask(identifier, pubkey);
  cache.set(key, asked);
  if (cache.size > KEPT) cache.delete(cache.keys().next().value!);
  return asked;
}
