// Marks an account made a moment ago, so that Nostru offers people to follow once.
// Kept in the session: it matters only right after the account is made.
const keyFor = (pubkey: string) => `nostru:newAccount:${pubkey}`;

export async function markNewAccount(pubkey: string): Promise<void> {
  await chrome.storage.session.set({ [keyFor(pubkey)]: true, [freshKeyFor(pubkey)]: Date.now() });
}

export async function isNewAccount(pubkey: string): Promise<boolean> {
  return (await chrome.storage.session.get(keyFor(pubkey)))[keyFor(pubkey)] === true;
}

export async function clearNewAccount(pubkey: string): Promise<void> {
  await chrome.storage.session.remove(keyFor(pubkey));
}

// An account made here less than an hour ago, which has not published a follow list yet. Relays that stay
// silent cannot hold an older list of it. The hour is there because its key may then be in use elsewhere too.
const FRESH_MS = 60 * 60 * 1000;
const freshKeyFor = (pubkey: string) => `nostru:noFollowsYet:${pubkey}`;

export async function hasNoFollowsYet(pubkey: string): Promise<boolean> {
  const madeAt: unknown = (await chrome.storage.session.get(freshKeyFor(pubkey)))[freshKeyFor(pubkey)];
  return typeof madeAt === 'number' && Date.now() - madeAt < FRESH_MS;
}

export async function clearNoFollowsYet(pubkey: string): Promise<void> {
  await chrome.storage.session.remove(freshKeyFor(pubkey));
}
