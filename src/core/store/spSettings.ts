// Silent Payments are off until the user turns them on, account by account.
export interface SpSettings {
  on: boolean;
  saved: boolean; // the user said that the payment key is saved outside Nostru
  since?: number; // up to 0.1.1: when the key in use was made here, in seconds
  made?: Record<string, number>; // the same for every key made here (see newPaymentKey.ts): nothing can have been paid to it before
}

const keyFor = (pubkey: string) => `nostru:sp:${pubkey}`;

export async function getSpSettings(pubkey: string): Promise<SpSettings | null> {
  const data = await chrome.storage.local.get(keyFor(pubkey));
  return (data[keyFor(pubkey)] as SpSettings | undefined) ?? null;
}

export async function setSpSettings(pubkey: string, settings: SpSettings): Promise<void> {
  await chrome.storage.local.set({ [keyFor(pubkey)]: settings });
}
