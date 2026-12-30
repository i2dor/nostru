// The emojis that were used last, the newest first. One list for the whole browser, like the GIFs.
export const LAST_EMOJIS_KEY = 'nostru:lastEmojis';
const MAX = 16;

export async function getLastEmojis(): Promise<string[]> {
  const stored = (await chrome.storage.local.get(LAST_EMOJIS_KEY))[LAST_EMOJIS_KEY];
  return Array.isArray(stored) ? stored.filter((e): e is string => typeof e === 'string' && e.length <= 24).slice(0, MAX) : [];
}

export async function rememberEmoji(emoji: string): Promise<void> {
  const before = await getLastEmojis();
  if (before[0] === emoji) return;
  await chrome.storage.local.set({ [LAST_EMOJIS_KEY]: [emoji, ...before.filter(e => e !== emoji)].slice(0, MAX) });
}
