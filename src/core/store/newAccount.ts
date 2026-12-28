// Marks an account made a moment ago, so that Nostru offers people to follow once.
// Kept in the session: it matters only right after the account is made.
const keyFor = (pubkey: string) => `nostru:newAccount:${pubkey}`;

export async function markNewAccount(pubkey: string): Promise<void> {
  await chrome.storage.session.set({ [keyFor(pubkey)]: true });
}

export async function isNewAccount(pubkey: string): Promise<boolean> {
  return (await chrome.storage.session.get(keyFor(pubkey)))[keyFor(pubkey)] === true;
}

export async function clearNewAccount(pubkey: string): Promise<void> {
  await chrome.storage.session.remove(keyFor(pubkey));
}
