import { safeServer } from '../media/blossom';

// Where the pictures of an account go. Empty: the user has not chosen in Nostru yet.
export const mediaServersKey = (pubkey: string) => `mediaServers:${pubkey}`;

export async function getMediaServers(pubkey: string): Promise<string[]> {
  const saved: unknown = (await chrome.storage.local.get(mediaServersKey(pubkey)))[mediaServersKey(pubkey)];
  return Array.isArray(saved) ? saved.flatMap(url => (typeof url === 'string' && safeServer(url)) || []) : [];
}

export async function saveMediaServers(pubkey: string, servers: string[]): Promise<void> {
  await chrome.storage.local.set({ [mediaServersKey(pubkey)]: servers });
}
