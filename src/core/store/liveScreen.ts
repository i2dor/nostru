const KEY = 'nostru:liveScreen';
export const LEAST = 0.12;
export const MOST = 0.7;

// How much of the height the picture of a live takes, as the user dragged it. null: Nostru chooses.
export const readShare = (raw: unknown): number | null =>
  (typeof raw === 'number' && Number.isFinite(raw) ? Math.min(MOST, Math.max(LEAST, raw)) : null);

export async function getLiveScreen(): Promise<number | null> {
  return readShare((await chrome.storage.local.get(KEY))[KEY]);
}

export async function saveLiveScreen(share: number | null): Promise<void> {
  if (share === null) await chrome.storage.local.remove(KEY);
  else await chrome.storage.local.set({ [KEY]: readShare(share) });
}
