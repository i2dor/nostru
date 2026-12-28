function key(pubkey: string): string {
  return `pins:${pubkey}`;
}

export async function getPins(pubkey: string): Promise<string[]> {
  const k = key(pubkey);
  const result = await chrome.storage.local.get(k);
  return (result[k] as string[] | undefined) ?? [];
}

export async function addPin(activePubkey: string, eventId: string): Promise<void> {
  const list = await getPins(activePubkey);
  const k = key(activePubkey);
  if (!list.includes(eventId)) {
    await chrome.storage.local.set({ [k]: [...list, eventId] });
  }
}

export async function removePin(activePubkey: string, eventId: string): Promise<void> {
  const list = await getPins(activePubkey);
  const k = key(activePubkey);
  await chrome.storage.local.set({ [k]: list.filter(id => id !== eventId) });
}
