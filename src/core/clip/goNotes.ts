// A click on the pop-up of a reminder, on its way to the Nostru that opens for it
const KEY = 'nostru:goNotes'; // in the session storage, which is memory only
const FRESH_MS = 10 * 60_000; // time to unlock the account

export const askForNotes = () => chrome.storage.session.set({ [KEY]: Date.now() });

export async function takeAskForNotes(): Promise<boolean> {
  const at = (await chrome.storage.session.get(KEY))[KEY] as number | undefined;
  if (!at) return false;
  await chrome.storage.session.remove(KEY);
  return Date.now() - at < FRESH_MS;
}

export function onAskForNotes(listener: () => void): () => void {
  const changed = (changes: Record<string, chrome.storage.StorageChange>) => { if (changes[KEY]?.newValue) listener(); };
  chrome.storage.session.onChanged.addListener(changed);
  return () => chrome.storage.session.onChanged.removeListener(changed);
}
