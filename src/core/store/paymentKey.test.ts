import { describe, it, expect, vi, beforeEach } from 'vitest';
import { encodePaymentKey, generatePaymentPriv, loadPaymentKeys, parsePaymentKey, setPaymentKey } from './paymentKey';

let store: Record<string, unknown> = {};
vi.stubGlobal('chrome', {
  storage: {
    local: {
      get: async (keys: string[]) => Object.fromEntries(keys.filter(k => k in store).map(k => [k, structuredClone(store[k])])),
      set: async (items: Record<string, unknown>) => { Object.assign(store, structuredClone(items)); },
    },
  },
});

const PUB = 'a'.repeat(64);
const SOCIAL = 'b'.repeat(64);
const ORDER = 'fffffffffffffffffffffffffffffffebaaedce6af48a03bbfd25e8cd0364141';

beforeEach(() => { store = {}; });

describe('generatePaymentPriv', () => {
  it('returns a new 64-char hex key each time', () => {
    const key = generatePaymentPriv();
    expect(key).toMatch(/^[0-9a-f]{64}$/);
    expect(generatePaymentPriv()).not.toBe(key);
  });
});

describe('encodePaymentKey and parsePaymentKey', () => {
  it('gives back the same key, also from hex, capitals and spaces', () => {
    const key = generatePaymentPriv();
    const text = encodePaymentKey(key);
    expect(text.startsWith('nostrupay1')).toBe(true);
    expect(parsePaymentKey(text, SOCIAL)).toBe(key);
    expect(parsePaymentKey(`  ${text.toUpperCase()}\n`, SOCIAL)).toBe(key);
    expect(parsePaymentKey(key, SOCIAL)).toBe(key);
  });

  it('finds a typo', () => {
    const text = encodePaymentKey(generatePaymentPriv());
    const typo = text.slice(0, -1) + (text.endsWith('q') ? 'p' : 'q');
    expect(() => parsePaymentKey(typo, SOCIAL)).toThrow('typo');
  });

  it('refuses a Nostr key', () => {
    expect(() => parsePaymentKey('nsec1abc', SOCIAL)).toThrow('Nostr key');
    expect(() => parsePaymentKey(SOCIAL, SOCIAL)).toThrow('Nostr key');
  });

  it('refuses text that is not a key', () => {
    for (const bad of ['', 'hello', '0'.repeat(64), ORDER, 'f'.repeat(64), 'a'.repeat(63)]) {
      expect(() => parsePaymentKey(bad, SOCIAL), bad).toThrow('Not a');
    }
  });
});

describe('setPaymentKey and loadPaymentKeys', () => {
  const [one, two] = ['1', '2'].map(d => d.padStart(64, '0'));

  it('saves the key encrypted and reads it back', async () => {
    await setPaymentKey(PUB, one, SOCIAL);
    expect(JSON.stringify(store).includes(one)).toBe(false);
    expect(await loadPaymentKeys(PUB, SOCIAL)).toEqual([one]);
    expect(await loadPaymentKeys('other', SOCIAL)).toEqual([]);
    expect(await loadPaymentKeys(PUB, 'c'.repeat(64))).toEqual([]);
  });

  it('keeps every key that was replaced, without doubles', async () => {
    await setPaymentKey(PUB, one, SOCIAL);
    await setPaymentKey(PUB, two, SOCIAL);
    expect(await loadPaymentKeys(PUB, SOCIAL)).toEqual([two, one]);
    await setPaymentKey(PUB, two, SOCIAL);
    expect(await loadPaymentKeys(PUB, SOCIAL)).toEqual([two, one]);
    await setPaymentKey(PUB, one, SOCIAL);
    expect(await loadPaymentKeys(PUB, SOCIAL)).toEqual([one, two]);
  });

  it('keeps a stored key that it cannot read', async () => {
    store[`nostru:paykey:${PUB}`] = 'damaged';
    await setPaymentKey(PUB, one, SOCIAL);
    expect(store[`nostru:paykeyOld:${PUB}`]).toEqual(['damaged']);
    expect(await loadPaymentKeys(PUB, SOCIAL)).toEqual([one]);
  });
});
