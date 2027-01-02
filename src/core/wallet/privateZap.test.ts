import { describe, expect, it } from 'vitest';
import { bech32 } from '@scure/base';
import { finalizeEvent, generateSecretKey, getPublicKey, nip04, verifyEvent, type NostrEvent } from 'nostr-tools';
import { hideSender, isHidden, isOwnHidden, PRIVATE_ZAP_KIND, sealedIn, senderIn } from './privateZap';

const [me, ana, eve] = [0, 1, 2].map(() => generateSecretKey());
const POST = '9'.repeat(64);
const own = (over: object = {}, key = me) => finalizeEvent({
  kind: PRIVATE_ZAP_KIND, content: 'for the bread', created_at: 1000, tags: [['relays', 'wss://a.example.com'], ['amount', '21000'], ['p', getPublicKey(ana)], ['e', POST], ['k', '1']], ...over,
}, key) as NostrEvent;
const open = (request: NostrEvent, key: Uint8Array) => senderIn(nip04.decrypt(key, request.pubkey, sealedIn(request)!), request, verifyEvent);

describe('a private zap', () => {
  it('shows everyone what is paid, and only the other person from whom', () => {
    const sent = hideSender(own(), getPublicKey(ana));
    expect(verifyEvent(sent)).toBe(true);
    expect(sent.kind).toBe(9734);
    expect(sent.content).toBe('');
    expect(JSON.stringify(sent)).not.toContain(getPublicKey(me));
    expect(JSON.stringify(sent)).not.toContain('bread');
    expect(sent.tags.slice(0, 5)).toEqual(own().tags);
    expect(sent.tags[5][1]).toMatch(/^pzap1[02-9ac-hj-np-z]+_iv1[02-9ac-hj-np-z]+$/);
    expect(open(sent, ana)).toEqual({ by: getPublicKey(me), words: 'for the bread' });
    expect(() => open(sent, eve)).toThrow();
  });

  it('has a new key each time, which Nostru knows as the sender’s own', () => {
    const [one, two] = [own(), own()].map(request => hideSender(request, getPublicKey(ana)));
    expect(one.pubkey).not.toBe(two.pubkey);
    expect(isOwnHidden(one.pubkey, getPublicKey(me))).toBe(true);
    expect(isOwnHidden(one.pubkey, getPublicKey(eve))).toBe(false);
  });

  it('believes only a signed request for this same zap', () => {
    const sent = hideSender(own(), getPublicKey(ana));
    expect(senderIn(JSON.stringify(own({ tags: [['p', getPublicKey(ana)], ['e', '8'.repeat(64)]] })), sent, verifyEvent)).toBeNull();
    expect(senderIn(JSON.stringify(own({ tags: [['p', getPublicKey(ana)]] })), sent, verifyEvent)).toBeNull();
    expect(senderIn(JSON.stringify(own({ kind: 1 })), sent, verifyEvent)).toBeNull();
    expect(senderIn(JSON.stringify({ ...own(), pubkey: getPublicKey(eve) }), sent, verifyEvent)).toBeNull();
    expect(senderIn('no json', sent, verifyEvent)).toBeNull();
    expect(senderIn('null', sent, verifyEvent)).toBeNull();
  });

  it('knows a zap without a name, in which there is nothing to read', () => {
    const anon = (...rest: string[]) => ({ tags: [['p', POST], ['anon', ...rest]] });
    expect(isHidden(anon())).toBe(true);
    expect(isHidden({ tags: [['p', POST]] })).toBe(false);
    const iv = bech32.encode('iv', bech32.toWords(new Uint8Array(16)), false);
    for (const tags of [anon(), anon(''), anon('pzap1'), anon('no_thing'), anon(`${iv}_${iv}`), anon(`x${'y'.repeat(20_001)}`)]) expect(sealedIn(tags)).toBeNull();
  });
});
