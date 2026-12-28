function key(pubkey: string): string {
  return `mutes:${pubkey}`;
}

export async function getMutes(pubkey: string): Promise<string[]> {
  const k = key(pubkey);
  const result = await chrome.storage.local.get(k);
  return (result[k] as string[] | undefined) ?? [];
}

export async function addMute(pubkey: string, target: string): Promise<void> {
  const list = await getMutes(pubkey);
  const k = key(pubkey);
  if (!list.includes(target)) {
    await chrome.storage.local.set({ [k]: [...list, target] });
  }
}

export async function removeMute(pubkey: string, target: string): Promise<void> {
  const list = await getMutes(pubkey);
  const k = key(pubkey);
  await chrome.storage.local.set({ [k]: list.filter(p => p !== target) });
}
