// What the browser's memory holds only while an account is open. Private messages opened by a signer app are kept
// there too, so that the phone is not asked twice; they go away together with the key.
export const SESSION_KEY = 'nostru:session';
export const OPENED_KEY = 'nostru:openedMessages';

// Which websites may read private messages for now, see store/permissions.ts
export const READERS_KEY = 'nostru:readers';

export function endSession(): Promise<void> {
  return chrome.storage.session.remove([SESSION_KEY, OPENED_KEY, READERS_KEY]);
}

// Returns the hex private key only when session.pubkey === activePubkey.
// If they differ the session belongs to a different account and must be refused.
export function sessionKeyForActive(
  session: { pubkey: string; hex?: string } | undefined, // no hex when the key is in a signer app
  activePubkey: string | undefined,
): string | null {
  if (!session || !activePubkey) return null;
  if (session.pubkey !== activePubkey) return null;
  return session.hex ?? null;
}

// Validates that the session is still consistent after a long approval wait.
// Throws if the wallet locked or the active account changed during the wait.
// Returns the post-approval hex key on success.
export function requireConsistentSession(
  preApprovalPubkey: string,
  postHex: string | null,
  postPubkey: string | null,
): string {
  if (postHex === null || postPubkey === null) throw new Error('Wallet locked during approval');
  if (postPubkey !== preApprovalPubkey) throw new Error('Account changed during approval');
  return postHex;
}
