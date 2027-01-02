import type { NostrEvent } from 'nostr-tools';
import { zapRequestFor } from '../events/live';
import { isHidden } from '../wallet/privateZap';

// A zap in a live is for everyone to see: a bubble over the picture, and a larger one stays above the chat for a while.
// by: null when they hide who they are
export interface LiveZap { id: string; by: string | null; sats: number; words: string; at: number }

export const bubbleMs = (sats: number): number => (sats >= 10_000 ? 12_000 : sats >= 1_000 ? 8_000 : 5_000);

const STAYS: [sats: number, minutes: number][] = [[100_000, 60], [21_000, 20], [5_000, 5], [1_000, 2]];
export const staysMinutes = (sats: number): number => STAYS.find(([from]) => sats >= from)?.[1] ?? 0;

// Those above the chat now, the largest first
export const staying = (zaps: LiveZap[], now: number): LiveZap[] =>
  zaps.filter(zap => zap.at + staysMinutes(zap.sats) * 60 > now).sort((a, b) => b.sats - a.sats || b.at - a.at);

type Receipt = { id: string; pubkey: string; created_at?: number; tags: string[][] };
export interface ReadZap { address: string; posts: string[]; key: string | null; isSigned: (event: NostrEvent) => boolean; satsOf: (receipt: Receipt) => number | null }

// Anyone can write a receipt. The wallet service of the host signs the real ones, with a key that it names (NIP-57).
// key null: that key is not known, so the receipt may not be real.
export function readZap(receipt: Receipt, { address, posts, key, isSigned, satsOf }: ReadZap): LiveZap | null {
  if (key && receipt.pubkey !== key) return null;
  const request = zapRequestFor(receipt, address, isSigned, posts);
  const sats = request && satsOf(receipt);
  return request && sats ? { id: receipt.id, by: isHidden(request) ? null : request.pubkey, sats, words: request.content.trim().slice(0, 280), at: receipt.created_at ?? 0 } : null;
}

// What one can send with a click. It goes from computer to computer: no relay sees it and nobody signs it.
export const REACTIONS = ['❤️', '🔥', '👏', '😂', '😮', '🚀'] as const;
export const readReaction = (said: unknown): string | null => (REACTIONS as readonly unknown[]).includes(said) ? said as string : null;
