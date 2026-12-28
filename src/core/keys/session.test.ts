import { describe, it, expect } from 'vitest';
import { sessionKeyForActive, requireConsistentSession } from './session';

describe('sessionKeyForActive', () => {
  const SESSION = { pubkey: 'aaa', hex: 'hexvalue' };

  it('returns null when session is undefined', () => {
    expect(sessionKeyForActive(undefined, 'aaa')).toBeNull();
  });

  it('returns null when activePubkey is undefined', () => {
    expect(sessionKeyForActive(SESSION, undefined)).toBeNull();
  });

  it('returns null when session pubkey differs from active pubkey', () => {
    // This is the C2 guard: a session left over from a different account must be refused
    expect(sessionKeyForActive({ pubkey: 'old-pubkey', hex: 'hexvalue' }, 'new-pubkey')).toBeNull();
  });

  it('returns hex when session pubkey matches active pubkey', () => {
    expect(sessionKeyForActive(SESSION, 'aaa')).toBe('hexvalue');
  });
});

describe('requireConsistentSession', () => {
  it('throws "Wallet locked during approval" when postHex is null', () => {
    expect(() => requireConsistentSession('pubkey-a', null, null))
      .toThrow('Wallet locked during approval');
  });

  it('throws "Account changed during approval" when pubkeys differ', () => {
    expect(() => requireConsistentSession('pubkey-a', 'hexvalue', 'pubkey-b'))
      .toThrow('Account changed during approval');
  });

  it('returns postHex when session is consistent', () => {
    expect(requireConsistentSession('pubkey-a', 'hexvalue', 'pubkey-a')).toBe('hexvalue');
  });
});
