// The wish to comment on the open page, from a menu of Chrome, on its way to the side panel of that window
const KEY = 'nostru:goPage'; // in the session storage, which is memory only
const FRESH_MS = 10 * 60_000; // time to unlock the account

export const askForPage = (windowId: number) => chrome.storage.session.set({ [KEY]: { windowId, at: Date.now() } });

export async function takeAskForPage(windowId: number | undefined): Promise<boolean> {
  const asked = (await chrome.storage.session.get(KEY))[KEY] as { windowId: number; at: number } | undefined;
  if (!asked || asked.windowId !== windowId) return false;
  await chrome.storage.session.remove(KEY);
  return Date.now() - asked.at < FRESH_MS;
}

export function onAskForPage(listener: () => void): () => void {
  const changed = (changes: Record<string, chrome.storage.StorageChange>) => { if (changes[KEY]?.newValue) listener(); };
  chrome.storage.session.onChanged.addListener(changed);
  return () => chrome.storage.session.onChanged.removeListener(changed);
}
