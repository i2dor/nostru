function key(pubkey: string): string {
  return `bookmarks:${pubkey}`;
}

export async function getBookmarks(pubkey: string): Promise<string[]> {
  const k = key(pubkey);
  const result = await chrome.storage.local.get(k);
  return (result[k] as string[] | undefined) ?? [];
}

export async function addBookmark(activePubkey: string, eventId: string): Promise<void> {
  const list = await getBookmarks(activePubkey);
  const k = key(activePubkey);
  if (!list.includes(eventId)) {
    await chrome.storage.local.set({ [k]: [...list, eventId] });
  }
}

export async function removeBookmark(activePubkey: string, eventId: string): Promise<void> {
  const list = await getBookmarks(activePubkey);
  const k = key(activePubkey);
  await chrome.storage.local.set({ [k]: list.filter(id => id !== eventId) });
}
