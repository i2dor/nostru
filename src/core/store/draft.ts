function key(pubkey: string): string {
  return `composer_draft:${pubkey}`;
}

export async function getDraft(pubkey: string): Promise<string> {
  const k = key(pubkey);
  const result = await chrome.storage.local.get(k);
  return (result[k] as string | undefined) ?? '';
}

export async function saveDraft(pubkey: string, text: string): Promise<void> {
  const k = key(pubkey);
  if (text) {
    await chrome.storage.local.set({ [k]: text });
  } else {
    await chrome.storage.local.remove(k);
  }
}

export async function clearDraft(pubkey: string): Promise<void> {
  await chrome.storage.local.remove(key(pubkey));
}
