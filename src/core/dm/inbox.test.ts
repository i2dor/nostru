import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { generateSecretKey, getPublicKey, nip04, nip59, type NostrEvent } from 'nostr-tools';
import { bytesToHex } from '@noble/hashes/utils.js';
import type NDK from '@nostr-dev-kit/ndk';
import type { RemoteLine, RemoteSession } from '../remote/signer';
import { localDmSigner } from './signer';
import type { DecryptedMessage } from './types';

const myKey = generateSecretKey();
const me = getPublicKey(myKey);
const friendKey = generateSecretKey();
const friend = getPublicKey(friendKey);

// Relays and the phone: what arrives, and which steps the phone was asked for
const { relays, phone } = vi.hoisted(() => ({
  relays: { found: null as null | { onWrap: (e: unknown) => void; onOld: (e: unknown) => void }, stop: vi.fn(), signIn: null as null | ((e: unknown) => Promise<unknown>) },
  phone: { asked: [] as string[], refuses: (() => false) as (text: string) => boolean, silent: false, signs: vi.fn() },
}));
vi.mock('./listening', () => ({
  followMessages: vi.fn((_ndk: unknown, _pubkey: string, key: (e: unknown) => Promise<unknown>, found: typeof relays.found) => {
    relays.found = found;
    relays.signIn = key;
    return relays.stop;
  }),
}));
vi.mock('../remote/signer', () => ({
  openLine: vi.fn(),
  signRemote: phone.signs,
  remoteDmSigner: () => {
    const signer = localDmSigner(bytesToHex(myKey));
    return { ...signer, decrypt: async (from: string, text: string, cipher: 'nip04' | 'nip44') => {
      phone.asked.push(cipher);
      if (phone.silent) await new Promise(() => {});
      if (phone.refuses(text)) throw new Error('Your signer app answered: no');
      return signer.decrypt(from, text, cipher);
    } };
  },
}));

import { BATCH, Inbox, inboxOf } from './inbox';

let memory: Record<string, unknown>;
let onMemory: ((changes: Record<string, { newValue?: unknown }>) => void)[];
const session: RemoteSession = { pubkey: me, clientKey: generateSecretKey(), info: { signer: 'a'.repeat(64), relays: ['wss://r.test'] } };
const line = { pubkey: me, ask: vi.fn(), close: vi.fn() } as unknown as RemoteLine;
const ndk = {} as NDK;

const wrap = (text: string, at = 1000): NostrEvent => {
  const event = nip59.wrapEvent({ kind: 14, content: text, tags: [['p', me]], created_at: at }, friendKey, me) as NostrEvent;
  return { ...event, created_at: at };
};
const texts = (inbox: Inbox) => inbox.getState().messages.map(m => m.content).sort();
const settle = () => vi.advanceTimersByTimeAsync(1600);

async function newInbox(start = true): Promise<Inbox> {
  const inbox = new Inbox(session, () => line);
  inbox.subscribe(() => {});
  inbox.connect(ndk);
  await inbox.ready;
  if (start) await inbox.start();
  await vi.advanceTimersByTimeAsync(0);
  return inbox;
}

beforeEach(() => {
  vi.useFakeTimers();
  memory = {};
  onMemory = [];
  relays.found = null;
  relays.stop.mockClear();
  phone.asked = [];
  phone.refuses = () => false;
  phone.silent = false;
  phone.signs.mockReset().mockResolvedValue({ id: 'signed' });
  vi.stubGlobal('chrome', { storage: { session: {
    get: async (key: string) => ({ [key]: memory[key] }),
    set: async (values: Record<string, unknown>) => { Object.assign(memory, JSON.parse(JSON.stringify(values))); },
    onChanged: { addListener: (f: (typeof onMemory)[0]) => { onMemory.push(f); }, removeListener: () => {} },
  } } });
});
afterEach(() => { vi.useRealTimers(); });

describe('the inbox of an account whose key is on the phone', () => {
  it('asks relays and the phone for nothing before the user says so', async () => {
    const inbox = await newInbox(false);
    expect(relays.found).toBeNull();
    expect(inbox.getState()).toMatchObject({ on: false, sealed: 0 });
  });

  it('opens the newest ones first, a few at once, and the rest when asked', async () => {
    const inbox = await newInbox();
    for (let i = 0; i < BATCH + 15; i++) relays.found!.onWrap(wrap(`m${i}`, 1000 + i));
    await settle();
    expect(texts(inbox)).toHaveLength(BATCH);
    expect(texts(inbox)).toContain(`m${BATCH + 14}`);
    expect(texts(inbox)).not.toContain('m0');
    expect(inbox.getState().sealed).toBe(15);
    expect(phone.asked).toHaveLength(BATCH * 2); // two envelopes each
    await inbox.open();
    expect(inbox.getState().sealed).toBe(5);
    await inbox.open(true);
    expect(inbox.getState()).toMatchObject({ sealed: 0, opening: false, error: '' });
    expect(texts(inbox)).toHaveLength(BATCH + 15);
  });

  it('opens what comes later by itself, also the old kind, but not without end', async () => {
    const inbox = await newInbox();
    relays.found!.onWrap(wrap('first'));
    await settle();
    await vi.advanceTimersByTimeAsync(10_000);
    relays.found!.onOld({ id: 'old', kind: 4, pubkey: friend, created_at: 5, tags: [['p', me]], content: await nip04.encrypt(bytesToHex(friendKey), me, 'second') });
    await settle();
    expect(texts(inbox)).toEqual(['first', 'second']);
    for (let round = 0; round < 6; round++) {
      for (let i = 0; i < BATCH; i++) relays.found!.onWrap(wrap(`spam ${round} ${i}`));
      await settle();
    }
    expect(inbox.getState().messages.length).toBeLessThanOrEqual(32);
    expect(inbox.getState().sealed).toBeGreaterThan(25);
  });

  it('does not ask twice after the panel was closed and opened again, and opens only what is new', async () => {
    const [a, b, c] = [wrap('a', 3), wrap('b', 2), wrap('c', 1)];
    const inbox = await newInbox();
    phone.refuses = text => text === b.content;
    for (const event of [a, b]) relays.found!.onWrap(event);
    await settle();
    expect(texts(inbox)).toEqual(['a']);
    expect(inbox.getState().sealed).toBe(1);

    phone.asked = [];
    phone.refuses = () => false;
    const again = await newInbox(false);
    expect(again.getState().on).toBe(true);
    expect(texts(again)).toEqual(['a']);
    for (const event of [a, b, c]) relays.found!.onWrap(event);
    await settle();
    expect(texts(again)).toEqual(['a', 'c']);
    expect(phone.asked).toHaveLength(2);
    expect(again.getState().sealed).toBe(1);
    await again.open();
    expect(texts(again)).toEqual(['a', 'b', 'c']);
  });

  it('does not ask for what went away already, and forgets what goes away', async () => {
    const inbox = await newInbox();
    const now = Math.floor(Date.now() / 1000);
    relays.found!.onWrap({ ...wrap('too late'), tags: [['p', me], ['expiration', String(now - 5)]] });
    expect(inbox.getState().sealed).toBe(0);
    const short = { ...wrap('not for long'), tags: [['p', me], ['expiration', String(now + 60)]] };
    relays.found!.onWrap(short);
    await settle();
    expect(inbox.getState().messages[0].expires).toBe(now + 60);
    await vi.advanceTimersByTimeAsync(61_000);
    relays.found!.onWrap(wrap('another'));
    await settle();
    const kept = Object.values(memory)[0] as { opened: Record<string, unknown> };
    expect(kept.opened[short.id]).toBeNull();
    expect(JSON.stringify(kept)).not.toContain('not for long');
  });

  it('says why nothing opened, and stops there', async () => {
    const inbox = await newInbox();
    phone.refuses = () => true;
    for (let i = 0; i < BATCH + 5; i++) relays.found!.onWrap(wrap(`m${i}`));
    await settle();
    expect(inbox.getState()).toMatchObject({ error: 'Your signer app answered: no', sealed: BATCH + 5, opening: false });
    phone.asked = [];
    await inbox.open(true);
    expect(phone.asked).toHaveLength(BATCH);
    phone.refuses = () => false;
    await inbox.open(true);
    expect(inbox.getState()).toMatchObject({ error: '', sealed: 0 });
  });

  it('stops waiting for a phone that does not answer, and can ask again', async () => {
    const inbox = await newInbox();
    phone.silent = true;
    relays.found!.onWrap(wrap('later'));
    await settle();
    expect(inbox.getState().opening).toBe(true);
    inbox.stop();
    await vi.advanceTimersByTimeAsync(0);
    expect(inbox.getState()).toMatchObject({ opening: false, sealed: 1, error: '' });
    phone.silent = false;
    await inbox.open();
    expect(texts(inbox)).toEqual(['later']);
  });

  it('leaves out what is no message, and does not ask for it again', async () => {
    const inbox = await newInbox();
    relays.found!.onWrap(nip59.wrapEvent({ kind: 1, content: 'x', tags: [] }, friendKey, me));
    await settle();
    expect(inbox.getState()).toMatchObject({ messages: [], sealed: 0 });
    expect(phone.asked).toHaveLength(2);
  });

  it('shows a sent message without asking the phone to open its copy', async () => {
    const inbox = await newInbox();
    const copy = wrap('mine');
    const message: DecryptedMessage = { id: 'x', from: me, people: [friend], content: 'mine', timestamp: 1, protocol: 'nip17' };
    await inbox.sent(message, copy.id);
    relays.found!.onWrap(copy);
    await settle();
    expect(texts(inbox)).toEqual(['mine']);
    expect(phone.asked).toEqual([]);
  });

  it('asks the phone at most three times to sign in to one relay', async () => {
    await newInbox();
    const event = { kind: 22242, content: '', tags: [['relay', 'wss://a.test'], ['challenge', 'c']], created_at: 1 };
    for (let i = 0; i < 3; i++) await relays.signIn!(event);
    await expect(relays.signIn!(event)).rejects.toThrow();
    expect(phone.signs).toHaveBeenCalledTimes(3);
  });

  it('forgets everything when Nostru locks or another account opens', async () => {
    for (const newValue of [undefined, { pubkey: friend }]) {
      onMemory = [];
      const inbox = await newInbox();
      relays.found!.onWrap(wrap('secret'));
      await settle();
      onMemory[0]({ 'nostru:session': { newValue: { pubkey: me } } });
      expect(texts(inbox)).toEqual(['secret']);
      relays.stop.mockClear();
      onMemory[0]({ 'nostru:session': { newValue } });
      expect(inbox.getState()).toMatchObject({ on: false, messages: [], sealed: 0 });
      expect(relays.stop).toHaveBeenCalledTimes(1);
      memory = {};
    }
  });

  it('is one for all screens, until the connection to the phone changes', () => {
    const first = inboxOf(session);
    expect(inboxOf({ ...session })).toBe(first);
    const other = inboxOf({ ...session, clientKey: generateSecretKey() });
    expect(other).not.toBe(first);
    expect(first.isClosed).toBe(true);
  });
});
