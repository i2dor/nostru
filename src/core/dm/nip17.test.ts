import { describe, it, expect, vi, beforeEach } from 'vitest';
import { generateSecretKey, getPublicKey, getEventHash, nip44, nip59, finalizeEvent, type NostrEvent } from 'nostr-tools';
import { bytesToHex } from '@noble/hashes/utils.js';
import { sendNip17, decryptNip17GiftWrap, writeRumor, type Outgoing } from './nip17';
import { localDmSigner, type DmSigner } from './signer';

const { deliver } = vi.hoisted(() => ({ deliver: vi.fn() }));
vi.mock('./socket', () => ({ deliver }));

// --- real keypairs for round-trip tests ---

const senderPrivkey = generateSecretKey();
const senderPrivkeyHex = bytesToHex(senderPrivkey);
const senderPubkey = getPublicKey(senderPrivkey);

const sender = localDmSigner(senderPrivkeyHex);

const recipientPrivkey = generateSecretKey();
const recipientPubkey = getPublicKey(recipientPrivkey);
const recipient = localDmSigner(bytesToHex(recipientPrivkey));

const theirs = ['wss://theirs.test'];
const mine = ['wss://mine.test'];

// -------------------- sendNip17 --------------------

describe('sendNip17', () => {
  it('puts the own copy on the other relays of the user when those for messages refuse it, but never a note to oneself', async () => {
    deliver.mockImplementation(async (relays: string[]) => (relays === mine ? 0 : 1));
    const other = ['wss://other.test'];
    const rumor = writeRumor({ content: 'hello' }, [recipientPubkey], senderPubkey);
    expect((await sendNip17(sender, rumor, [{ pubkey: recipientPubkey, relays: theirs }], mine, other)).copy).toBe('elsewhere');
    expect(deliver.mock.calls.map(c => c[0])).toEqual([theirs, mine, other]);
    expect((deliver.mock.calls[2][1] as NostrEvent).id).toBe((deliver.mock.calls[1][1] as NostrEvent).id);
    deliver.mockClear();
    await expect(sendNip17(sender, writeRumor({ content: 'milk' }, [senderPubkey], senderPubkey), [], mine, other)).rejects.toThrow('your message relays');
    expect(deliver.mock.calls.map(c => c[0])).toEqual([mine]);
  });

  type Delivery = [string[], NostrEvent, DmSigner['sign'] | undefined];
  const deliveries = () => deliver.mock.calls as unknown as Delivery[];
  const say = () => sendNip17(sender, writeRumor({ content: 'hello' }, [recipientPubkey], senderPubkey), [{ pubkey: recipientPubkey, relays: theirs }], mine);
  beforeEach(() => { deliver.mockReset().mockResolvedValue(1); });

  it('names on both envelopes when the message disappears, a little later than the message itself, and reactions go with it', async () => {
    const at = Math.floor(Date.now() / 1000) + 3600;
    const rumor = writeRumor({ content: 'psst', expires: at }, [recipientPubkey], senderPubkey);
    const { message } = await sendNip17(sender, rumor, [{ pubkey: recipientPubkey, relays: theirs }], mine);
    expect(message.expires).toBe(at);
    for (const [, wrap] of deliveries()) {
      const outside = Number(wrap.tags.find(t => t[0] === 'expiration')![1]);
      expect(outside).toBeGreaterThanOrEqual(at);
      expect(outside).toBeLessThanOrEqual(at + 361);
    }
    const wrap = deliveries()[0][1];
    const seal = JSON.parse(await recipient.decrypt(wrap.pubkey, wrap.content, 'nip44')) as NostrEvent;
    expect(seal.tags.map(t => t[0])).toEqual(['expiration']);
    expect((await decryptNip17GiftWrap(wrap, recipient))?.expires).toBe(at);
    expect(writeRumor({ reaction: '+', to: message }, [recipientPubkey], senderPubkey).tags).toContainEqual(['expiration', String(at)]);
  });

  it('believes another app that says it only on the envelope', async () => {
    const rumor = writeRumor({ content: 'psst' }, [recipientPubkey], senderPubkey);
    const seal = await sender.sign({ kind: 13, content: await sender.encrypt(recipientPubkey, JSON.stringify(rumor), 'nip44'), tags: [], created_at: 1 });
    const key = generateSecretKey();
    const wrap = finalizeEvent({ kind: 1059, content: nip44.encrypt(JSON.stringify(seal), nip44.getConversationKey(key, recipientPubkey)), tags: [['p', recipientPubkey], ['expiration', '99']], created_at: 1 }, key);
    expect((await decryptNip17GiftWrap(wrap, recipient))?.expires).toBe(99);
  });

  it('sends one wrap to the relays of the recipient and one to our own, and both open to the same message', async () => {
    const sent = await say();
    expect(deliveries().map(d => d[0])).toEqual([theirs, mine]);
    const [forThem, forMe] = deliveries().map(d => d[1]);
    expect([forThem.kind, forMe.kind]).toEqual([1059, 1059]);
    expect(forThem.tags).toEqual([['p', recipientPubkey]]);
    expect(forMe.tags).toEqual([['p', senderPubkey]]);
    const read = await decryptNip17GiftWrap(forThem, recipient);
    expect(read).toEqual({ ...sent.message, people: [senderPubkey] });
    expect(await decryptNip17GiftWrap(forMe, sender)).toEqual(sent.message);
    expect(sent).toMatchObject({ copyId: forMe.id, copy: 'kept', missed: [] });
  });

  it('never shows the key of the sender to the relays of the recipient', async () => {
    await say();
    const [toThem, toMe] = deliveries();
    expect(toThem[2]).toBeUndefined();
    expect(toThem[1].pubkey).not.toBe(senderPubkey);
    expect(JSON.stringify(toThem[1])).not.toContain(senderPubkey);
    expect((await toMe[2]!({ kind: 22242, content: '', tags: [], created_at: 1 })).pubkey).toBe(senderPubkey);
  });

  it('hides when it was sent', async () => {
    await say();
    const now = Math.floor(Date.now() / 1000);
    for (const [, wrap] of deliveries()) {
      expect(wrap.created_at).toBeLessThanOrEqual(now + 1);
      expect(wrap.created_at).toBeGreaterThan(now - 2 * 24 * 3600 - 5);
    }
  });

  it('fails, without a copy, when no relay of the recipient took it', async () => {
    deliver.mockResolvedValue(0);
    await expect(say()).rejects.toThrow('Nothing was sent');
    expect(deliver).toHaveBeenCalledTimes(1);
  });

  it('says so when only the own copy was not saved', async () => {
    deliver.mockResolvedValueOnce(1).mockResolvedValueOnce(0);
    expect((await say()).copy).toBe('lost');
  });
});

describe('groups', () => {
  const thirdKey = generateSecretKey();
  const third = getPublicKey(thirdKey);
  const people = [recipientPubkey, third].sort();
  const to = [{ pubkey: recipientPubkey, relays: theirs }, { pubkey: third, relays: ['wss://third.test'] }];
  beforeEach(() => { deliver.mockReset().mockResolvedValue(1); });

  it('gives everyone the same message in an envelope of their own', async () => {
    const sent = await sendNip17(sender, writeRumor({ content: 'hi all', subject: 'Trip' }, people, senderPubkey), to, mine);
    const calls = deliver.mock.calls as unknown as [string[], NostrEvent][];
    expect(calls.map(c => c[0])).toEqual([theirs, ['wss://third.test'], mine]);
    const forThird = await decryptNip17GiftWrap(calls[1][1], localDmSigner(bytesToHex(thirdKey)));
    expect(forThird).toMatchObject({ id: sent.message.id, content: 'hi all', subject: 'Trip', from: senderPubkey, people: [senderPubkey, recipientPubkey].sort() });
    expect(sent.message.people).toEqual(people);
    expect(await decryptNip17GiftWrap(calls[1][1], recipient)).toBeNull();
  });

  it('says who did not get it, and sends the very same message again to them alone', async () => {
    deliver.mockImplementation(async (relays: string[]) => (relays[0] === 'wss://third.test' ? 0 : 1));
    const rumor = writeRumor({ content: 'hi' }, people, senderPubkey);
    expect((await sendNip17(sender, rumor, to, mine)).missed).toEqual([third]);
    deliver.mockReset().mockResolvedValue(1);
    const again = await sendNip17(sender, rumor, [to[1]], mine);
    expect(again.message.id).toBe(rumor.id);
    expect(deliver.mock.calls.map(c => c[0])).toEqual([['wss://third.test'], mine]);
  });

  it('names the writer last in a reaction, after the others', () => {
    expect(writeRumor({ reaction: '😂', to: { id: 'e', from: third, protocol: 'nip17' } }, people, senderPubkey).tags)
      .toEqual([['e', 'e'], ['p', recipientPubkey], ['p', third], ['k', '14']]);
  });

  it('keeps notes to oneself on the own relays, and fails when none takes them', async () => {
    const note = writeRumor({ content: 'milk' }, [senderPubkey], senderPubkey);
    const sent = await sendNip17(sender, note, [{ pubkey: senderPubkey, relays: theirs }], mine);
    expect(deliver.mock.calls.map(c => c[0])).toEqual([mine]);
    expect(sent.message.people).toEqual([senderPubkey]);
    deliver.mockResolvedValue(0);
    await expect(sendNip17(sender, note, [], mine)).rejects.toThrow('your message relays');
  });
});

describe('answers, reactions and taking back', () => {
  beforeEach(() => { deliver.mockReset().mockResolvedValue(1); });
  const id = 'e'.repeat(64);
  const both = async (out: Outgoing) => {
    const { message } = await sendNip17(sender, writeRumor(out, [recipientPubkey], senderPubkey), [{ pubkey: recipientPubkey, relays: theirs }], mine);
    const [forThem, forMe] = deliver.mock.calls.map(call => call[1] as NostrEvent);
    return { message, theirs: await decryptNip17GiftWrap(forThem, recipient), mine: await decryptNip17GiftWrap(forMe, sender), wire: forThem };
  };

  it('names the message that is answered', async () => {
    const sent = await both({ content: 'yes', answerTo: id });
    expect(sent.message).toMatchObject({ content: 'yes', about: [id], people: [recipientPubkey] });
    expect(sent.message.type).toBeUndefined();
    expect(sent.theirs).toEqual({ ...sent.message, people: [senderPubkey] });
    expect(sent.mine).toEqual(sent.message);
  });

  it('writes a message again, with the old date and what it stands for', async () => {
    const before = 'e'.repeat(64);
    const rumor = writeRumor({ content: 'hello', edits: before, signs: [] }, [recipientPubkey], senderPubkey, 1000);
    expect(rumor).toMatchObject({ kind: 14, created_at: 1000, tags: [['p', recipientPubkey], ['edited', before]] });
    const { message } = await sendNip17(sender, rumor, [{ pubkey: recipientPubkey, relays: theirs }], mine);
    expect(message).toMatchObject({ content: 'hello', edited: before, timestamp: 1000 });
  });

  it('sends a reaction in an envelope too, so that relays do not see it', async () => {
    const sent = await both({ reaction: '😂', to: { id, from: recipientPubkey, protocol: 'nip17' } });
    expect(sent.theirs).toMatchObject({ type: 'reaction', content: '😂', about: [id], from: senderPubkey });
    expect(sent.wire.kind).toBe(1059);
    expect(JSON.stringify(sent.wire)).not.toContain(id);
  });

  it('takes several things back at once', async () => {
    const sent = await both({ takeBack: [id, 'f'.repeat(64)] });
    expect(sent.theirs).toMatchObject({ type: 'deletion', about: [id, 'f'.repeat(64)] });
  });

  it('goes by the last message that is not only mentioned', async () => {
    const wrap = nip59.wrapEvent({ kind: 14, content: 'x', tags: [['p', recipientPubkey], ['e', 'a'.repeat(64)], ['e', id], ['e', 'b'.repeat(64), '', 'mention']] }, senderPrivkey, recipientPubkey) as NostrEvent;
    expect((await decryptNip17GiftWrap(wrap, recipient))!.about).toEqual([id]);
  });
});

// -------------------- decryptNip17GiftWrap --------------------

describe('decryptNip17GiftWrap', () => {
  it('round-trips: decrypt what we wrapped for recipient', async () => {
    const wrap = nip59.wrapEvent(
      { kind: 14, content: 'secret msg', tags: [['p', recipientPubkey]] },
      senderPrivkey,
      recipientPubkey,
    ) as NostrEvent;

    const msg = await decryptNip17GiftWrap(wrap, recipient);
    expect(msg).not.toBeNull();
    expect(msg!.content).toBe('secret msg');
    expect(msg!.from).toBe(senderPubkey);
    expect(msg!.people).toEqual([senderPubkey]);
    expect(msg!.protocol).toBe('nip17');
    expect(msg!.timestamp).toBeGreaterThan(0);
  });

  it('round-trips: decrypt self-copy wrapped to sender', async () => {
    const wrap = nip59.wrapEvent(
      { kind: 14, content: 'my sent msg', tags: [['p', recipientPubkey]] },
      senderPrivkey,
      senderPubkey,
    ) as NostrEvent;

    const msg = await decryptNip17GiftWrap(wrap, sender);
    expect(msg).not.toBeNull();
    expect(msg!.content).toBe('my sent msg');
    expect(msg!.from).toBe(senderPubkey);
    expect(msg!.people).toEqual([recipientPubkey]);
  });

  it('returns null for non-kind-14 rumor', async () => {
    // Wrap a kind-1 event - should be rejected
    const wrap = nip59.wrapEvent(
      { kind: 1, content: 'public note', tags: [] },
      senderPrivkey,
      recipientPubkey,
    ) as NostrEvent;

    const msg = await decryptNip17GiftWrap(wrap, recipient);
    expect(msg).toBeNull();
  });

  it('knows everyone in the conversation, its name, and a file that it cannot open', async () => {
    const open = (kind: number, tags: string[][], content: string) => decryptNip17GiftWrap(
      nip59.wrapEvent({ kind, content, tags }, senderPrivkey, recipientPubkey) as NostrEvent, recipient);
    const third = 'c'.repeat(64);
    expect(await open(15, [['p', recipientPubkey]], 'https://files.test/x')).toMatchObject({ content: 'Sent a file that Nostru cannot open.' });
    expect((await open(14, [['p', senderPubkey], ['p', recipientPubkey]], 'one'))!.people).toEqual([senderPubkey]);
    expect(await open(14, [['p', recipientPubkey], ['p', third], ['p', 'junk'], ['subject', ' Trip ']], 'all')).toMatchObject({ people: [senderPubkey, third].sort(), subject: 'Trip' });
  });

  it('returns null when decryption fails (wrong key)', async () => {
    const wrap = nip59.wrapEvent(
      { kind: 14, content: 'hi', tags: [['p', recipientPubkey]] },
      senderPrivkey,
      recipientPubkey,
    ) as NostrEvent;

    const wrongKey = bytesToHex(generateSecretKey());
    const msg = await decryptNip17GiftWrap(wrap, localDmSigner(wrongKey));
    expect(msg).toBeNull();
  });

  it('returns null for seal with invalid signature', async () => {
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

    const msg = await decryptNip17GiftWrap(wrap, recipient);
    expect(msg).toBeNull();
  });

  it('returns null when rumor pubkey does not match seal pubkey (sender authenticity check)', async () => {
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

    const msg = await decryptNip17GiftWrap(wrap, recipient);
    // rumor.pubkey (otherPubkey) != seal.pubkey (senderPubkey) -> must return null
    expect(msg).toBeNull();
  });

  it('accepts missing rumor id and calculates it', async () => {
    // nip59.wrapEvent produces rumors without an id field (NIP-59 spec)
    // Previously, getEventHash(rumor) !== undefined would immediately return null
    const wrap = nip59.wrapEvent(
      { kind: 14, content: 'no-id test', tags: [['p', recipientPubkey]] },
      senderPrivkey,
      recipientPubkey,
    ) as NostrEvent;

    const msg = await decryptNip17GiftWrap(wrap, recipient);
    expect(msg).not.toBeNull();
    // id must be a valid 64-char hex string (calculated from rumor content)
    expect(msg!.id).toMatch(/^[0-9a-f]{64}$/);
  });
});
