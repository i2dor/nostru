import { alone } from './alone';

// Where this account receives private messages, kept so that the background knows it too
export async function getMessageRelays(pubkey: string): Promise<string[]> {
  const k = `dmRelays:${pubkey}`;
  return ((await chrome.storage.local.get(k))[k] as string[] | undefined) ?? [];
}

export async function saveMessageRelays(pubkey: string, relays: string[]): Promise<void> {
  await chrome.storage.local.set({ [`dmRelays:${pubkey}`]: relays });
}

// Encrypted messages carry a false date, up to two days back, so their date cannot tell which ones are new.
// The ones already seen are remembered by id instead. null: nothing was looked at yet.
const MAX_SEEN = 5000;

export async function getSeenMessages(pubkey: string): Promise<string[] | null> {
  const k = `dmSeen:${pubkey}`;
  return ((await chrome.storage.local.get(k))[k] as string[] | undefined) ?? null;
}

export async function addSeenMessages(pubkey: string, ids: string[]): Promise<void> {
  await alone('nostru:dmSeen', async () => {
    const seen = (await getSeenMessages(pubkey)) ?? [];
    await chrome.storage.local.set({ [`dmSeen:${pubkey}`]: [...new Set([...seen, ...ids])].slice(-MAX_SEEN) });
  });
}
