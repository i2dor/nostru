import { beforeEach, describe, expect, it, vi } from 'vitest';
import { lnurlOf } from '../wallet/lnurl';
import { getReceiptKey, readReceipt, zappedBy, saveReceiptKey } from './receipt';

// 250,000 sats, from the BOLT11 text itself
const COFFEE = 'lnbc2500u1pvjluezpp5qqqsyqcyq5rqwzqfqqqsyqcyq5rqwzqfqqqsyqcyq5rqwzqfqypqdq5xysxxatsyp3k7enxv4jsxqzpuaztrnwngzn3kdzw5hydlzf03qdgm2hdq27cqv3agm2awhz5se903vruatfhq77w3ls4evs3ch9zw97j25emudupq63nyw24cg27h2rspfj9srp';
const [ME, ANA, SHOP, EVE] = ['a', 'b', 'c', 'd'].map(c => c.repeat(64));
const request = (over: object = {}) => ({ id: 'r', sig: 's', kind: 9734, pubkey: ANA, created_at: 1, content: ' thanks ', tags: [['p', ME], ['amount', '250000000']], ...over });
const receipt = (asked: object | string = request(), pubkey = SHOP, bolt11 = COFFEE) => ({ pubkey, tags: [['p', ME], ['bolt11', bolt11], ['description', typeof asked === 'string' ? asked : JSON.stringify(asked)]] });
const signed = () => true;
const OWN = { key: SHOP, address: 'me@shop.example' };

describe('readReceipt', () => {
  it('says who sent how much, and whether the wallet service signed it', () => {
    expect(readReceipt(receipt(), ME, OWN, signed)).toEqual({ by: ANA, msats: 250_000_000, words: 'thanks', sure: true });
    expect(readReceipt(receipt(request(), EVE), ME, OWN, signed)?.sure).toBe(false);
    expect(readReceipt(receipt(), ME, null, signed)?.sure).toBe(false);
    expect(readReceipt(receipt(request({ tags: [['p', ME]] })), ME, OWN, signed)?.sure).toBe(true);
  });

  it('keeps a hidden sender apart, and says where the name may be', () => {
    const hidden = request({ content: '', tags: [['p', ME], ['amount', '250000000'], ['anon', 'pzap1x_iv1y']] });
    expect(readReceipt(receipt(hidden), ME, OWN, signed)).toEqual({ by: null, msats: 250_000_000, words: '', sure: true, request: hidden });
  });

  it('is not sure when the money went to somebody else at the same service', () => {
    const to = (lnurl: string) => readReceipt(receipt(request({ tags: [['p', ME], ['lnurl', lnurl]] })), ME, OWN, signed)?.sure;
    expect(to(lnurlOf('eve@shop.example'))).toBe(false);
    expect(to('eve@shop.example')).toBe(false);
    expect(to(lnurlOf('me@shop.example'))).toBe(true);
    expect(to(lnurlOf('me@shop.example').toUpperCase())).toBe(true);
    expect(to('something else')).toBe(true);
  });

  it('refuses what cannot be one', () => {
    expect(readReceipt(receipt(), ME, OWN, () => false)).toBeNull();
    expect(readReceipt(receipt(), EVE, OWN, signed)).toBeNull();
    expect(readReceipt(receipt(request({ kind: 1 })), ME, OWN, signed)).toBeNull();
    expect(readReceipt(receipt(request({ tags: [['p', EVE]] })), ME, OWN, signed)).toBeNull();
    expect(readReceipt(receipt(request({ tags: [['p', ME], ['amount', '1000']] })), ME, OWN, signed)).toBeNull();
    expect(readReceipt(receipt(request(), SHOP, 'lnbc1'), ME, OWN, signed)).toBeNull();
    expect(readReceipt(receipt('no json'), ME, OWN, signed)).toBeNull();
    expect(readReceipt({ pubkey: SHOP, tags: [] }, ME, OWN, signed)).toBeNull();
  });
});

describe('whether a zap is from the user', () => {
  const POST = '9'.repeat(64);
  const sent = (by: string, tags = [['p', EVE], ['e', POST]], kind = 9734) => ({ kind: 9735, tags: [['P', ME], ['description', JSON.stringify({ kind, pubkey: by, content: '', tags })]] });
  it('goes by the signed request, not by what the receipt says', () => {
    expect(zappedBy(sent(ME), ME, POST, () => true)).toBe(true);
    expect(zappedBy(sent(ME), ME, POST, () => false)).toBe(false);
    expect(zappedBy(sent(EVE), ME, POST, () => true)).toBe(false);
    expect(zappedBy(sent(ME, [['e', '8'.repeat(64)]]), ME, POST, () => true)).toBe(false);
    expect(zappedBy(sent(ME, [], 1), ME, POST, () => true)).toBe(false);
    expect(zappedBy({ ...sent(ME), kind: 7 }, ME, POST, () => true)).toBe(false);
    expect(zappedBy({ kind: 9735, tags: [['description', 'no json']] }, ME, POST, () => true)).toBe(false);
    expect(zappedBy(sent(''), '', POST, () => true)).toBe(false);
    const older = sent(ME, [['e', '8'.repeat(64)], ['a', '30023:x:y']]);
    expect(zappedBy(older, ME, POST, () => true, '30023:x:y')).toBe(true);
    expect(zappedBy(older, ME, POST, () => true, '30023:x:z')).toBe(false);
  });
});

describe('the key of the own wallet service', () => {
  const store: Record<string, unknown> = {};
  beforeEach(() => {
    vi.stubGlobal('chrome', { storage: { local: {
      get: async (k: string) => (k in store ? { [k]: store[k] } : {}),
      set: async (o: object) => { Object.assign(store, o); },
      remove: async (k: string) => { delete store[k]; },
    } } });
  });

  it('is kept for each account, and forgotten when there is none', async () => {
    expect(await getReceiptKey(ME)).toBeNull();
    await saveReceiptKey(ME, OWN);
    expect(await getReceiptKey(ME)).toEqual(OWN);
    expect(await getReceiptKey(ANA)).toBeNull();
    await saveReceiptKey(ME, null);
    expect(store).toEqual({});
    store[`nostru:receiptKey:${ME}`] = SHOP; // as older versions kept it
    expect(await getReceiptKey(ME)).toEqual({ key: SHOP, address: '' });
  });
});
