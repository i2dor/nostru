import { describe, it, expect } from 'vitest';
import { finalizeEvent, generateSecretKey, getPublicKey, nip44, type Event, type EventTemplate } from 'nostr-tools';
import type { BunkerSignerParams } from 'nostr-tools/nip46';
import { answer, connectWithLink, executeRemote, newInvitation, proveKey, waitForScan } from './signer';

const accountKey = generateSecretKey();
const account = getPublicKey(accountKey);
const talkKey = generateSecretKey(); // the app talks with a key of its own
const other = generateSecretKey();

type Answer = { result?: string; error?: string };

// Relay and signer app in one: gives each request to the app and its answers back to Nostru
function phone(respond: (method: string, params: string[]) => Answer) {
  const seen: string[] = [];
  let toNostru: ((e: Event) => void) | undefined;
  const send = (client: string, data: object) => {
    const content = nip44.encrypt(JSON.stringify(data), nip44.getConversationKey(talkKey, client));
    const event = finalizeEvent({ kind: 24133, content, tags: [['p', client]], created_at: Math.floor(Date.now() / 1000) }, talkKey);
    setTimeout(() => toNostru?.(event), 0);
  };
  const pool = {
    destroy: () => {},
    subscribe: (_relays: string[], _filter: object, handlers: { onevent: (e: Event) => void }) => {
      toNostru = handlers.onevent;
      return { close: () => {} };
    },
    publish: (_relays: string[], event: Event) => {
      const { id, method, params } = JSON.parse(nip44.decrypt(event.content, nip44.getConversationKey(talkKey, event.pubkey)));
      seen.push(method);
      send(event.pubkey, { id, ...respond(method, params) });
      return [Promise.resolve('ok')];
    },
  } as unknown as NonNullable<BunkerSignerParams['pool']>;
  return { pool, seen, scan: (uri: string) => {
    const url = new URL(uri);
    send(uri.slice('nostrconnect://'.length, 'nostrconnect://'.length + 64), { id: 'x', result: url.searchParams.get('secret') });
  } };
}

const sign = (key: Uint8Array, change: Partial<EventTemplate> = {}) => (method: string, params: string[]): Answer => {
  if (method === 'get_public_key') return { result: account };
  if (method === 'connect') return { result: 'ack' };
  if (method === 'sign_event') return { result: JSON.stringify(finalizeEvent({ ...JSON.parse(params[0]), ...change }, key)) };
  return { error: 'not allowed' };
};

const session = { pubkey: account, clientKey: generateSecretKey(), info: { signer: getPublicKey(talkKey), relays: ['wss://r.example'] } };
const event = { kind: 1, content: 'hello', tags: [['t', 'x']], created_at: 1700000000 };

describe('connecting', () => {
  it('learns the account from the app that scanned the code, and keeps no account key', async () => {
    const { pool, scan } = phone(sign(accountKey));
    const invitation = newInvitation();
    expect(invitation.uri.startsWith(`nostrconnect://${getPublicKey(invitation.clientKey)}?`)).toBe(true);
    const waiting = waitForScan(invitation, new AbortController().signal, pool);
    scan(invitation.uri);
    const connected = await waiting;
    expect(connected.pubkey).toBe(account);
    expect(connected.info.signer).toBe(getPublicKey(talkKey));
    expect(connected.info.relays.length).toBe(3);
    expect(getPublicKey(connected.clientKey) === account).toBe(false);
  });

  it('works with a pasted link, and refuses other text', async () => {
    const { pool, seen } = phone(sign(accountKey));
    const connected = await connectWithLink(`  bunker://${getPublicKey(talkKey)}?relay=wss%3A%2F%2Fr.example&secret=s1 `, pool);
    expect(connected.pubkey).toBe(account);
    expect(connected.info.relays).toEqual(['wss://r.example']);
    expect(seen).toEqual(['connect', 'get_public_key']);
    await expect(connectWithLink('me@example.com', pool)).rejects.toThrow('bunker://');
    await expect(connectWithLink(`bunker://${account}?relay=http%3A%2F%2Fr.example`, pool)).rejects.toThrow('no relay');
  });
});

describe('signing for a website', () => {
  it('returns the event that the app signed', async () => {
    const signed = await executeRemote('signEvent', { event }, session, phone(sign(accountKey)).pool) as Event;
    expect([signed.pubkey, signed.content, signed.created_at]).toEqual([account, 'hello', 1700000000]);
  });

  it('refuses another account, a changed event and a wrong shape', async () => {
    await expect(executeRemote('signEvent', { event }, session, phone(sign(other)).pool)).rejects.toThrow('another account');
    await expect(executeRemote('signEvent', { event }, session, phone(sign(accountKey, { content: 'bye' })).pool)).rejects.toThrow('changed');
    await expect(executeRemote('signEvent', { event: { kind: 1 } }, session, phone(sign(accountKey)).pool)).rejects.toThrow('signEvent');
  });

  it('passes on a refusal in words', async () => {
    await expect(executeRemote('nip44.decrypt', { pubkey: account, ciphertext: 'x' }, session, phone(sign(accountKey)).pool)).rejects.toThrow('not allowed');
  });
});

describe('moving a key to the phone', () => {
  it('is allowed only after the app signed with that very key', async () => {
    const good = phone(sign(accountKey));
    await proveKey(session, account, good.pool);
    expect(good.seen).toEqual(['sign_event']);
    await expect(proveKey(session, account, phone(sign(other)).pool)).rejects.toThrow('another account');
    await expect(proveKey(session, getPublicKey(other), phone(sign(accountKey)).pool)).rejects.toThrow('another account');
  });
});

describe('answer', () => {
  it('gives up after a while, and says when nothing could be reached', async () => {
    await expect(answer(new Promise(() => {}), 10)).rejects.toThrow('No answer');
    await expect(answer(Promise.any([Promise.reject(new Error('offline'))]))).rejects.toThrow('Could not reach');
  });
});
