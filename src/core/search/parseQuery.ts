import { decode } from 'nostr-tools/nip19';

export type ParseResult =
  | { action: 'open-profile'; pubkey: string }
  | { action: 'open-note'; id: string }
  | null;

export function parseQuery(input: string): ParseResult {
  const trimmed = input.trim();

  if (trimmed.startsWith('npub1')) {
    try {
      const { type, data } = decode(trimmed);
      if (type === 'npub') return { action: 'open-profile', pubkey: data as string };
    } catch { /* invalid */ }
  }

  if (trimmed.startsWith('nprofile1')) {
    try {
      const { type, data } = decode(trimmed);
      if (type === 'nprofile') return { action: 'open-profile', pubkey: (data as { pubkey: string }).pubkey };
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
      if (type === 'nevent') return { action: 'open-note', id: (data as { id: string }).id };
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
