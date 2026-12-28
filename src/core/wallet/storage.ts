function key(pubkey: string): string {
  return `nwcUri:${pubkey}`;
}

export async function getNwcUri(pubkey: string): Promise<string | null> {
  const k = key(pubkey);
  const data = await chrome.storage.local.get(k);
  return (data[k] as string) ?? null;
}

export async function setNwcUri(pubkey: string, uri: string): Promise<void> {
  await chrome.storage.local.set({ [key(pubkey)]: uri });
}

export async function clearNwcUri(pubkey: string): Promise<void> {
  await chrome.storage.local.remove(key(pubkey));
}
