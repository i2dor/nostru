import { describe, it, expect, vi, beforeEach } from 'vitest';
import { generateSecretKey, getPublicKey, getEventHash, nip44, nip59, finalizeEvent, type NostrEvent } from 'nostr-tools';
import { bytesToHex } from '@noble/hashes/utils.js';
import { sendNip17, decryptNip17GiftWrap } from './nip17';

// mocks for sendNip17

const mockPublish = vi.fn().mockResolvedValue(undefined);

vi.mock('@nostr-dev-kit/ndk', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@nostr-dev-kit/ndk')>();
  return {
    ...actual,
    NDKEvent: vi.fn().mockImplementation((_ndk: unknown, raw: unknown) => ({
      ...(raw as object),
      publish: mockPublish,
    })),
    NDKRelaySet: { fromRelayUrls: vi.fn().mockReturnValue({}) },
  };
});

vi.mock('@noble/hashes/utils.js', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@noble/hashes/utils.js')>();
  return actual; // use real hexToBytes - needed for real nip59 crypto
});

// --- real keypairs for round-trip tests ---

const senderPrivkey = generateSecretKey();
const senderPrivkeyHex = bytesToHex(senderPrivkey);
const senderPubkey = getPublicKey(senderPrivkey);

const recipientPrivkey = generateSecretKey();
const recipientPubkey = getPublicKey(recipientPrivkey);

const fakeNdk = {} as Parameters<typeof sendNip17>[0];

// -------------------- sendNip17 --------------------

describe('sendNip17', () => {
  beforeEach(() => vi.clearAllMocks());

  it('publishes exactly two gift wraps', async () => {
    await sendNip17(fakeNdk, senderPrivkeyHex, recipientPubkey, 'hello');
    expect(mockPublish).toHaveBeenCalledTimes(2);
  });

  it('creates kind-1059 events', async () => {
    await sendNip17(fakeNdk, senderPrivkeyHex, recipientPubkey, 'hello');
    const { NDKEvent } = await import('@nostr-dev-kit/ndk');
    const calls = vi.mocked(NDKEvent).mock.calls as unknown as [unknown, { kind: number }][];
    expect(calls.every(([, ev]) => ev.kind === 1059)).toBe(true);
  });
});

// -------------------- decryptNip17GiftWrap --------------------

describe('decryptNip17GiftWrap', () => {
  it('round-trips: decrypt what we wrapped for recipient', () => {
    const wrap = nip59.wrapEvent(
      { kind: 14, content: 'secret msg', tags: [['p', recipientPubkey]] },
      senderPrivkey,
      recipientPubkey,
    ) as NostrEvent;

    const msg = decryptNip17GiftWrap(wrap, bytesToHex(recipientPrivkey), recipientPubkey);
    expect(msg).not.toBeNull();
    expect(msg!.content).toBe('secret msg');
    expect(msg!.from).toBe(senderPubkey);
    expect(msg!.to).toBe(recipientPubkey);
    expect(msg!.protocol).toBe('nip17');
    expect(msg!.timestamp).toBeGreaterThan(0);
  });

  it('round-trips: decrypt self-copy wrapped to sender', () => {
    const wrap = nip59.wrapEvent(
      { kind: 14, content: 'my sent msg', tags: [['p', recipientPubkey]] },
      senderPrivkey,
      senderPubkey,
    ) as NostrEvent;

    const msg = decryptNip17GiftWrap(wrap, senderPrivkeyHex, senderPubkey);
    expect(msg).not.toBeNull();
    expect(msg!.content).toBe('my sent msg');
    expect(msg!.from).toBe(senderPubkey);
    expect(msg!.to).toBe(recipientPubkey);
  });

  it('returns null for non-kind-14 rumor', () => {
    // Wrap a kind-1 event - should be rejected
    const wrap = nip59.wrapEvent(
      { kind: 1, content: 'public note', tags: [] },
      senderPrivkey,
      recipientPubkey,
    ) as NostrEvent;

    const msg = decryptNip17GiftWrap(wrap, bytesToHex(recipientPrivkey), recipientPubkey);
    expect(msg).toBeNull();
  });

  it('returns null when decryption fails (wrong key)', () => {
    const wrap = nip59.wrapEvent(
      { kind: 14, content: 'hi', tags: [['p', recipientPubkey]] },
      senderPrivkey,
      recipientPubkey,
    ) as NostrEvent;

    const wrongKey = bytesToHex(generateSecretKey());
    const msg = decryptNip17GiftWrap(wrap, wrongKey, recipientPubkey);
    expect(msg).toBeNull();
  });

  it('returns null for seal with invalid signature', () => {
    const now = Math.floor(Date.now() / 1000);

    // Build rumor with CORRECT id (so the id-integrity check passes and verifyEvent actually
    // checks the signature - previously used '0'.repeat(64) which failed at the id check
    // before ever reaching verifyEvent, giving false confidence)
    const rumorBase = {
      kind: 14 as const, content: 'tampered msg', tags: [['p', recipientPubkey]],
      pubkey: senderPubkey, created_at: now,
    };
    const correctRumorId = getEventHash({ ...rumorBase, sig: '', id: '' } as unknown as NostrEvent);
    const rumorJson = JSON.stringify({ ...rumorBase, id: correctRumorId, sig: '0'.repeat(128) });

    // Encrypt rumor into seal (using sender->sender conv key because NIP-59 seal uses
    // the SENDER's privkey with the SENDER's pubkey as the recipient, so we match that)
    const sealConvKey = nip44.getConversationKey(senderPrivkey, senderPubkey);
    const encryptedRumor = nip44.encrypt(rumorJson, sealConvKey);

    // Create a valid seal signed by sender, then corrupt its signature
    const validSeal = finalizeEvent({
      kind: 13 as const, content: encryptedRumor, tags: [], created_at: now,
    }, senderPrivkey);
    const tamperedSeal: NostrEvent = { ...validSeal, sig: 'a'.repeat(128) };

    // Wrap the tampered seal in a gift wrap to recipient
    const ephemeralPrivkey = generateSecretKey();
    const wrapConvKey = nip44.getConversationKey(ephemeralPrivkey, recipientPubkey);
    const wrappedContent = nip44.encrypt(JSON.stringify(tamperedSeal), wrapConvKey);
    const wrap: NostrEvent = finalizeEvent({
      kind: 1059 as const, content: wrappedContent, tags: [['p', recipientPubkey]], created_at: now,
    }, ephemeralPrivkey);

    const msg = decryptNip17GiftWrap(wrap, bytesToHex(recipientPrivkey), recipientPubkey);
    expect(msg).toBeNull();
  });

  it('returns null when rumor pubkey does not match seal pubkey (sender authenticity check)', () => {
    // Build a valid gift wrap where the rumor claims a different pubkey than the seal
    const otherPrivkey = generateSecretKey();
    const otherPubkey = getPublicKey(otherPrivkey);
    const now = Math.floor(Date.now() / 1000);

    // Build rumor whose pubkey matches the SEAL (senderPubkey) so nip59 produces a valid seal,
    // then we manually replace the rumor pubkey with otherPubkey inside the already-encrypted payload
    // by crafting it directly

    const fakeRumorBase = {
      kind: 14 as const, content: 'spoofed msg', tags: [['p', recipientPubkey]],
      pubkey: otherPubkey, // DIFFERENT from sealPubkey
      created_at: now,
    };
    // ID must still be correct for the rumor so the id check passes
    const correctId = getEventHash({ ...fakeRumorBase, id: '', sig: '' } as unknown as NostrEvent);
    const fakeRumorJson = JSON.stringify({ ...fakeRumorBase, id: correctId, sig: '0'.repeat(128) });

    // Seal it with senderPrivkey (sealPubkey = senderPubkey), so verifyEvent(seal) passes
    const convKey = nip44.getConversationKey(senderPrivkey, senderPubkey);
    const encryptedRumor = nip44.encrypt(fakeRumorJson, convKey);
    const seal = finalizeEvent({
      kind: 13 as const, content: encryptedRumor, tags: [], created_at: now,
    }, senderPrivkey);

    // Wrap to recipient
    const ephemeralPrivkey = generateSecretKey();
    const wrapConvKey = nip44.getConversationKey(ephemeralPrivkey, recipientPubkey);
    const wrappedContent = nip44.encrypt(JSON.stringify(seal), wrapConvKey);
    const wrap: NostrEvent = finalizeEvent({
      kind: 1059 as const, content: wrappedContent, tags: [['p', recipientPubkey]], created_at: now,
    }, ephemeralPrivkey);

    const msg = decryptNip17GiftWrap(wrap, bytesToHex(recipientPrivkey), recipientPubkey);
    // rumor.pubkey (otherPubkey) != seal.pubkey (senderPubkey) -> must return null
    expect(msg).toBeNull();
  });

  it('accepts missing rumor id and calculates it', () => {
    // nip59.wrapEvent produces rumors without an id field (NIP-59 spec)
    // Previously, getEventHash(rumor) !== undefined would immediately return null
    const wrap = nip59.wrapEvent(
      { kind: 14, content: 'no-id test', tags: [['p', recipientPubkey]] },
      senderPrivkey,
      recipientPubkey,
    ) as NostrEvent;

    const msg = decryptNip17GiftWrap(wrap, bytesToHex(recipientPrivkey), recipientPubkey);
    expect(msg).not.toBeNull();
    // id must be a valid 64-char hex string (calculated from rumor content)
    expect(msg!.id).toMatch(/^[0-9a-f]{64}$/);
  });
});
