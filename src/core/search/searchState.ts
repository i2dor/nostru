import type { CollectUpdate } from '../events/collect';
import { parseNpubToHex } from './parseQuery';

export type SearchState = 'loading' | 'results' | 'empty' | 'no-answer';

export function searchState(u: CollectUpdate | null): SearchState {
  if (!u) return 'loading';
  if (u.events.length > 0) return 'results';
  if (!u.done) return 'loading';
  return u.answered > 0 ? 'empty' : 'no-answer';
}

export function authorState(text: string): { pubkey?: string; invalid: boolean } {
  if (!text.trim()) return { invalid: false };
  const pubkey = parseNpubToHex(text);
  return pubkey ? { pubkey, invalid: false } : { invalid: true };
}
