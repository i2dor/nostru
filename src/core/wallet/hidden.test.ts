import { describe, expect, it } from 'vitest';
import NDK, { NDKPrivateKeySigner } from '@nostr-dev-kit/ndk';
import { finalizeEvent, generateSecretKey, getPublicKey, nip04, nip19, type NostrEvent } from 'nostr-tools';
import { bytesToHex } from '@noble/hashes/utils.js';
import { sealedIn, senderIn } from './privateZap';
import { buildZapRequest } from './zap';

const [mine, theirs] = [generateSecretKey(), generateSecretKey()];
const [me, them, other] = [getPublicKey(mine), getPublicKey(theirs), getPublicKey(generateSecretKey())];
const ndk = new NDK({ signer: new NDKPrivateKeySigner(bytesToHex(mine)) });
const post = finalizeEvent({ kind: 1, content: 'hi', tags: [], created_at: 1 }, theirs);
const comment = `from your sister #divorce nostr:${nip19.npubEncode(other)} nostr:${nip19.noteEncode('a'.repeat(64))}`;
const ask = async (hidden: boolean) => JSON.parse(await buildZapRequest(ndk, { recipientPubkey: them, lnurl: 'lnurl1x', amountMsats: 21000, relayUrls: ['wss://a.example.com'], comment, note: post as never, hidden })) as NostrEvent;

// With NDK as it is, since NDK by itself makes tags from what is written
describe('what everyone sees of a zap', () => {
  it('says nothing of the comment when it is private', async () => {
    const request = await ask(true);
    expect(request.tags.map(t => t[0]).sort()).toEqual(['amount', 'anon', 'e', 'k', 'lnurl', 'p', 'relays']);
    expect(request.tags.filter(t => t[0] === 'p')).toEqual([['p', them]]);
    expect(JSON.stringify(request)).not.toMatch(/divorce|sister/);
    expect(JSON.stringify(request)).not.toContain(me);
    expect(JSON.stringify(request)).not.toContain(other);
    expect(request.content).toBe('');
    const inside = nip04.decrypt(theirs, request.pubkey, sealedIn(request)!);
    expect(senderIn(inside, request, () => true)).toEqual({ by: me, words: comment });
  });

  it('names only whoever gets it when it is public', async () => {
    const request = await ask(false);
    expect(request.tags.filter(t => ['p', 't', 'q'].includes(t[0]))).toEqual([['p', them]]);
    expect(request.content).toBe(comment);
  });
});
