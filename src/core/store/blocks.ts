function key(pubkey: string): string {
  return `blocks:${pubkey}`;
}

export async function getBlocks(pubkey: string): Promise<string[]> {
  const k = key(pubkey);
  const result = await chrome.storage.local.get(k);
  return (result[k] as string[] | undefined) ?? [];
}

export async function addBlock(activePubkey: string, target: string): Promise<void> {
  const list = await getBlocks(activePubkey);
  const k = key(activePubkey);
  if (!list.includes(target)) {
    await chrome.storage.local.set({ [k]: [...list, target] });
  }
}

export async function removeBlock(activePubkey: string, target: string): Promise<void> {
  const list = await getBlocks(activePubkey);
  const k = key(activePubkey);
  await chrome.storage.local.set({ [k]: list.filter(p => p !== target) });
}
