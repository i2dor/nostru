// Message hooks are React glue; protocol behaviour is covered by:
//   src/core/dm/nip17.test.ts  (gift wrap send + decrypt round-trip)
//   src/core/dm/nip04.test.ts  (kind-4 send + decrypt round-trip)
//   src/core/dm/relays.test.ts (whose relays, and which kind of message goes out)
// This file verifies exports exist so renames surface immediately.

import { describe, it, expect, vi } from 'vitest';

vi.mock('../../core/ndk', () => ({ useNDK: vi.fn(() => ({ ndk: null })) }));
vi.mock('../context/AccountContext', () => ({
  useAccount: vi.fn(() => ({ session: { status: 'locked' } })),
  useRemoteSession: vi.fn(() => null),
}));
vi.mock('../../core/keys', () => ({ bytesToHex: vi.fn(() => 'aa') }));
vi.mock('../../core/dm/nip17', () => ({ decryptNip17GiftWrap: vi.fn(), sendNip17: vi.fn(), writeRumor: vi.fn() }));
vi.mock('../../core/dm/nip04', () => ({ decryptNip04: vi.fn(), sendNip04: vi.fn() }));
vi.mock('../../core/dm/relays', () => ({ findMessageRelays: vi.fn(), forgetMessageRelays: vi.fn(), relaysIn: vi.fn(), safeRelay: vi.fn(), MESSAGE_RELAYS_KIND: 10050 }));
vi.mock('../../core/dm/listening', () => ({ followMessages: vi.fn() }));
vi.mock('../../core/dm/signer', () => ({ localDmSigner: vi.fn() }));
vi.mock('../../core/dm/inbox', () => ({ inboxOf: vi.fn() }));
vi.mock('../../core/remote/signer', () => ({ openLine: vi.fn(), remoteDmSigner: vi.fn() }));
vi.mock('../../core/events/fetch', () => ({ onPublished: vi.fn() }));

describe('messages/hooks module API', () => {
  it('exports its hooks as functions', async () => {
    const { useConversations, useSendDM, useRelaysOf, useOwnMessageRelays } = await import('./hooks');
    expect(typeof useRelaysOf).toBe('function');
    expect(typeof useOwnMessageRelays).toBe('function');
    expect(typeof useConversations).toBe('function');
    expect(typeof useSendDM).toBe('function');
  });
});
