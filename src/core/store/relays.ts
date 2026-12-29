import { DEFAULT_RELAYS } from '../ndk/config';

const SHARED_KEY = 'relays'; // up to 0.1.6 all accounts had one list. It stays the start for accounts without their own.

export const relaysKey = (pubkey: string | null) => (pubkey ? `relays:${pubkey}` : SHARED_KEY);

export interface RelayConfig {
  url: string;
  read: boolean;
  write: boolean;
}

const DEFAULT_CONFIGS: RelayConfig[] = DEFAULT_RELAYS.map(url => ({ url, read: true, write: true }));

function toRelayConfigs(raw: unknown): RelayConfig[] {
  if (!Array.isArray(raw) || raw.length === 0) return [];
  // Backward compat: old format was string[]
  if (typeof raw[0] === 'string') {
    return (raw as string[]).map(url => ({ url, read: true, write: true }));
  }
  return raw as RelayConfig[];
}

async function read(key: string): Promise<RelayConfig[]> {
  return toRelayConfigs((await chrome.storage.local.get(key))[key]);
}

export async function getSavedRelays(pubkey: string | null): Promise<RelayConfig[]> {
  const own = pubkey ? await read(relaysKey(pubkey)) : [];
  if (own.length) return own;
  const shared = await read(SHARED_KEY);
  return shared.length ? shared : [...DEFAULT_CONFIGS];
}

export async function hasOwnRelays(pubkey: string): Promise<boolean> {
  return (await read(relaysKey(pubkey))).length > 0;
}

export async function saveRelays(relays: RelayConfig[], pubkey: string | null): Promise<void> {
  await chrome.storage.local.set({ [relaysKey(pubkey)]: relays });
}
