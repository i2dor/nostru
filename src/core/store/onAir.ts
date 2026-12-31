import type { NostrEvent } from 'nostr-tools';

// The user's own live: what was announced. It stays here when its tab is closed without ending it, so that it can be
// ended later.
export const onAirKey = (pubkey: string) => `nostru:onAir:${pubkey}`;

export async function getOnAir(pubkey: string): Promise<NostrEvent | null> {
  const event = (await chrome.storage.local.get(onAirKey(pubkey)))[onAirKey(pubkey)] as NostrEvent | undefined;
  return Array.isArray(event?.tags) ? event : null;
}

export async function saveOnAir(pubkey: string, event: NostrEvent): Promise<void> {
  await chrome.storage.local.set({ [onAirKey(pubkey)]: event });
}

export async function clearOnAir(pubkey: string): Promise<void> {
  await chrome.storage.local.remove(onAirKey(pubkey));
}

// The tab that is live says so again and again
const BEAT = 'nostru:onAirAt'; // in the session storage, which is memory only
const SILENT_MS = 150_000;     // Chrome slows down a tab that nobody looks at

export const beat = () => chrome.storage.session.set({ [BEAT]: Date.now() });
export const stopBeat = () => chrome.storage.session.remove(BEAT);

export async function isOnAir(): Promise<boolean> {
  const at = (await chrome.storage.session.get(BEAT))[BEAT];
  return typeof at === 'number' && Date.now() - at < SILENT_MS;
}

// "Go live", pressed in the side panel, on its way to the tab: Chrome asks for the camera only there
const ASK = 'nostru:goLive'; // in the session storage, which is memory only
const FRESH_MS = 10 * 60_000;

export const askToGoLive = () => chrome.storage.session.set({ [ASK]: Date.now() });

export async function takeAskToGoLive(): Promise<boolean> {
  const at = (await chrome.storage.session.get(ASK))[ASK] as number | undefined;
  if (!at) return false;
  await chrome.storage.session.remove(ASK);
  return Date.now() - at < FRESH_MS;
}

export function onAskToGoLive(listener: () => void): () => void {
  const changed = (changes: Record<string, chrome.storage.StorageChange>) => { if (changes[ASK]?.newValue) listener(); };
  chrome.storage.session.onChanged.addListener(changed);
  return () => chrome.storage.session.onChanged.removeListener(changed);
}
