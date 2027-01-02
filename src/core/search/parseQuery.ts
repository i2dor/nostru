import { decode } from 'nostr-tools/nip19';

export type ParseResult =
  | { action: 'open-profile'; pubkey: string; relays?: string[] }
  | { action: 'open-note'; id: string; author?: string; relays?: string[] }
  | { action: 'open-address'; kind: number; pubkey: string; identifier: string; relays?: string[] }
  | null;

export function parseQuery(input: string): ParseResult {
  // A code as it is, or at the end of a link such as https://njump.me/nevent1...
  const written = input.trim();
  const trimmed = /^(?:nostr:|https:\/\/\S+\/)((?:npub|nprofile|note|nevent|naddr)1[02-9ac-hj-np-z]+)\/?$/.exec(written)?.[1] ?? written;

  if (trimmed.startsWith('npub1')) {
    try {
      const { type, data } = decode(trimmed);
      if (type === 'npub') return { action: 'open-profile', pubkey: data as string };
    } catch { /* invalid */ }
  }

  if (trimmed.startsWith('nprofile1')) {
    try {
      const { type, data } = decode(trimmed);
      if (type === 'nprofile') {
        const { pubkey, relays } = data as { pubkey: string; relays?: string[] };
        const secure = (relays ?? []).filter(url => url.startsWith('wss://')).slice(0, 3); // where this person can be found
        return { action: 'open-profile', pubkey, ...(secure.length ? { relays: secure } : {}) };
      }
    } catch { /* invalid */ }
  }

  if (trimmed.startsWith('note1')) {
    try {
      const { type, data } = decode(trimmed);
      if (type === 'note') return { action: 'open-note', id: data as string };
    } catch { /* invalid */ }
  }

  if (trimmed.startsWith('nevent1')) {
    try {
      const { type, data } = decode(trimmed);
      if (type === 'nevent') {
        const { id, author, relays } = data as { id: string; author?: string; relays?: string[] };
        return { action: 'open-note', id, ...(author ? { author } : {}), ...(relays?.length ? { relays } : {}) };
      }
    } catch { /* invalid */ }
  }

  if (trimmed.startsWith('naddr1')) {
    try {
      const { type, data } = decode(trimmed);
      if (type === 'naddr') {
        const { kind, pubkey, identifier, relays } = data as { kind: number; pubkey: string; identifier: string; relays?: string[] };
        return { action: 'open-address', kind, pubkey, identifier, ...(relays?.length ? { relays } : {}) };
      }
    } catch { /* invalid */ }
  }

  if (/^[0-9a-f]{64}$/i.test(trimmed)) {
    return { action: 'open-profile', pubkey: trimmed.toLowerCase() };
  }

  return null;
}

export function parseNpubToHex(input: string): string | null {
  const trimmed = input.trim();
  if (/^[0-9a-f]{64}$/i.test(trimmed)) return trimmed.toLowerCase();
  if (trimmed.startsWith('npub1')) {
    try {
      const { type, data } = decode(trimmed);
      if (type === 'npub') return data as string;
    } catch { /* invalid */ }
  }
  return null;
}
