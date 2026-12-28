// Returns the hex private key only when session.pubkey === activePubkey.
// If they differ the session belongs to a different account and must be refused.
export function sessionKeyForActive(
  session: { pubkey: string; hex: string } | undefined,
  activePubkey: string | undefined,
): string | null {
  if (!session || !activePubkey) return null;
  if (session.pubkey !== activePubkey) return null;
  return session.hex;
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
