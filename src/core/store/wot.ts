export const WOT_VERSION = 3;

export interface WotCache {
  version: number;
  entries: string[];
  timestamp: number;
  followsHash: string;
}

const WOT_TTL_MS = 24 * 60 * 60 * 1000;

export function hashFollows(follows: string[]): string {
  return [...follows].sort().join(',');
}

export async function getWotCache(pubkey: string): Promise<WotCache | null> {
  const result = await chrome.storage.local.get(`wot:${pubkey}`);
  return (result[`wot:${pubkey}`] as WotCache | undefined) ?? null;
}

export async function saveWotCache(pubkey: string, cache: WotCache): Promise<void> {
  await chrome.storage.local.set({ [`wot:${pubkey}`]: cache });
}

// version: a list saved by an older build is rebuilt
export function isWotStale(cache: WotCache, currentFollows: string[]): boolean {
  return cache.version !== WOT_VERSION
    || Date.now() - cache.timestamp > WOT_TTL_MS
    || cache.followsHash !== hashFollows(currentFollows);
}
