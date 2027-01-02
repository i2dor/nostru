import { isPublicHost } from '../relays/safe';
import { decode } from 'nostr-tools/nip19';

const WAIT_MS = 8000;

// Whose key this is: an npub or nprofile, a key, name@domain, or just a name at nostru.net
export async function whoIs(word: string): Promise<string> {
  if (/^[0-9a-f]{64}$/i.test(word)) return word.toLowerCase();
  if (/^(nostr:)?(npub|nprofile)1/.test(word)) {
    try {
      const { type, data } = decode(word.replace(/^nostr:/, ''));
      if (type === 'npub') return data;
      if (type === 'nprofile') return data.pubkey;
    } catch { /* said below */ }
    throw new Error('not a valid key');
  }
  const [name, domain = 'nostru.net'] = word.toLowerCase().split('@');
  if (!/^[a-z0-9_.-]+$/.test(name) || !/^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(domain)) throw new Error('not a name');
  if (!isPublicHost(domain)) throw new Error('not a name');
  const res = await fetch(`https://${domain}/.well-known/nostr.json?name=${encodeURIComponent(name)}`, { redirect: 'error', credentials: 'omit', signal: AbortSignal.timeout(WAIT_MS) });
  if (!res.ok) throw new Error(`${domain} does not answer`);
  const { names } = await res.json() as { names?: Record<string, unknown> };
  const pubkey = names && Object.hasOwn(names, name) ? names[name] : undefined;
  if (typeof pubkey !== 'string' || !/^[0-9a-f]{64}$/.test(pubkey)) throw new Error(`nobody at ${domain} has this name`);
  return pubkey;
}
