// Posts this account deleted. A relay may keep serving them, so they stay hidden here too.
const MAX = 2000;

function key(pubkey: string): string {
  return `deletedNotes:${pubkey}`;
}

export async function getDeletedNotes(pubkey: string): Promise<string[]> {
  const k = key(pubkey);
  const result = await chrome.storage.local.get(k);
  return (result[k] as string[] | undefined) ?? [];
}

export async function addDeletedNote(pubkey: string, eventId: string): Promise<void> {
  const list = await getDeletedNotes(pubkey);
  if (list.includes(eventId)) return;
  await chrome.storage.local.set({ [key(pubkey)]: [...list, eventId].slice(-MAX) });
}
