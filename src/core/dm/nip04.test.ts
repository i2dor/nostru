import { describe, it, expect, vi, beforeEach } from 'vitest';
import { generateSecretKey, getPublicKey, nip04, type NostrEvent } from 'nostr-tools';
import { bytesToHex } from '@noble/hashes/utils.js';
import { sendNip04, decryptNip04 } from './nip04';
import { localDmSigner } from './signer';

const { deliver } = vi.hoisted(() => ({ deliver: vi.fn() }));
vi.mock('./socket', () => ({ deliver }));

const senderPrivkey = generateSecretKey();
const senderPrivkeyHex = bytesToHex(senderPrivkey);
const senderPubkey = getPublicKey(senderPrivkey);

const recipientPrivkey = generateSecretKey();
const recipientPrivkeyHex = bytesToHex(recipientPrivkey);
const recipientPubkey = getPublicKey(recipientPrivkey);

// -------------------- sendNip04 --------------------

describe('sendNip04', () => {
  beforeEach(() => { deliver.mockReset().mockResolvedValue(1); });

  it('gives one kind-4 event for the recipient to the relays it was told', async () => {
    const message = await sendNip04(localDmSigner(senderPrivkeyHex), recipientPubkey, 'hi', ['wss://a.test', 'wss://b.test']);
    expect(deliver).toHaveBeenCalledTimes(1);
    const [relays, event] = deliver.mock.calls[0] as unknown as [string[], NostrEvent];
    expect(relays).toEqual(['wss://a.test', 'wss://b.test']);
    expect(event.kind).toBe(4);
    expect(event.tags).toEqual([['p', recipientPubkey]]);
    expect(await decryptNip04(event, localDmSigner(recipientPrivkeyHex))).toEqual({ ...message, people: [senderPubkey] });
  });

  it('fails when no relay took it', async () => {
    deliver.mockResolvedValue(0);
    await expect(sendNip04(localDmSigner(senderPrivkeyHex), recipientPubkey, 'hi', ['wss://a.test'])).rejects.toThrow('Nothing was sent');
  });
});

// -------------------- decryptNip04 --------------------

describe('decryptNip04', () => {
  async function makeEncryptedEvent(from: string, fromHex: string, to: string, plaintext: string) {
    const encrypted = await nip04.encrypt(fromHex, to, plaintext);
    return {
      id: 'evt1',
      pubkey: from,
      content: encrypted,
      created_at: 1700000000,
      tags: [['p', to]],
    };
  }

  it('decrypts received message (from sender)', async () => {
    const event = await makeEncryptedEvent(senderPubkey, senderPrivkeyHex, recipientPubkey, 'hello');
    const msg = await decryptNip04(event, localDmSigner(recipientPrivkeyHex));
    expect(msg).not.toBeNull();
    expect(msg!.content).toBe('hello');
    expect(msg!.from).toBe(senderPubkey);
    expect(msg!.people).toEqual([senderPubkey]);
    expect(msg!.protocol).toBe('nip04');
  });

  it('decrypts sent message (authored by self)', async () => {
    const event = await makeEncryptedEvent(senderPubkey, senderPrivkeyHex, recipientPubkey, 'sent by me');
    const msg = await decryptNip04(event, localDmSigner(senderPrivkeyHex));
    expect(msg).not.toBeNull();
    expect(msg!.content).toBe('sent by me');
    expect(msg!.from).toBe(senderPubkey);
    expect(msg!.people).toEqual([recipientPubkey]);
  });

  it('returns null on decryption failure', async () => {
    const event = {
      id: 'x',
      pubkey: senderPubkey,
      content: 'not-valid-ciphertext',
      created_at: 1700000000,
      tags: [['p', recipientPubkey]],
    };
    const msg = await decryptNip04(event, localDmSigner(recipientPrivkeyHex));
    expect(msg).toBeNull();
  });
});
