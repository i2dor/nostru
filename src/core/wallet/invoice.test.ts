import { describe, expect, it } from 'vitest';
import { bech32 } from '@scure/base';
import { sha256 } from '@noble/hashes/sha2.js';
import { isMadeFor, readInvoice, satsText } from './invoice';

// From the BOLT11 text itself
const COFFEE = 'lnbc2500u1pvjluezpp5qqqsyqcyq5rqwzqfqqqsyqcyq5rqwzqfqqqsyqcyq5rqwzqfqypqdq5xysxxatsyp3k7enxv4jsxqzpuaztrnwngzn3kdzw5hydlzf03qdgm2hdq27cqv3agm2awhz5se903vruatfhq77w3ls4evs3ch9zw97j25emudupq63nyw24cg27h2rspfj9srp';
const ANY_AMOUNT = 'lnbc1pvjluezpp5qqqsyqcyq5rqwzqfqqqsyqcyq5rqwzqfqqqsyqcyq5rqwzqfqypqdpl2pkx2ctnv5sxxmmwwd5kgetjypeh2ursdae8g6twvus8g6rfwvs8qun0dfjkxaq8rkx3yf5tcsyz3d73gafnh3cax9rn449d9p5uxz9ezhhypd0elx87sjle52x86fux2ypatgddc6k63n7erqz25le42c4u4ecky03ylcqca784w';

describe('invoices that somebody wrote', () => {
  it('reads the amount, what it is for and until when', () => {
    expect(readInvoice(COFFEE)).toEqual({ code: COFFEE, msats: 250_000_000, about: '1 cup coffee', expiresAt: 1496314658 + 60 });
    expect(readInvoice(` lightning:${COFFEE.toUpperCase()} `)?.code).toBe(COFFEE);
  });

  it('knows one without an amount, good for an hour', () => {
    expect(readInvoice(ANY_AMOUNT)).toMatchObject({ msats: null, expiresAt: 1496314658 + 3600 });
  });

  it('refuses a mistake, and what is not for real bitcoin', () => {
    expect(readInvoice(`${COFFEE.slice(0, -1)}q`)).toBeNull();
    expect(readInvoice(COFFEE.replace('lnbc', 'lntb'))).toBeNull();
    expect(readInvoice('lnbc')).toBeNull();
    expect(readInvoice('')).toBeNull();
  });

  it('knows whether it was made for this payment', () => {
    const tag = (kind: number, words: number[]) => [kind, words.length >> 5, words.length & 31, ...words];
    const withHash = (text: string) => bech32.encode('lnbc20m', [
      1, 12, 18, 31, 28, 25, 2, ...tag(1, bech32.toWords(new Uint8Array(32).fill(7))), ...tag(23, bech32.toWords(sha256(new TextEncoder().encode(text)))), ...new Array<number>(104).fill(0),
    ], 2000);
    expect(readInvoice(withHash('my zap'))).not.toBeNull();
    expect(isMadeFor(withHash('my zap'), ['my zap', 'their words'])).toBe(true);
    expect(isMadeFor(withHash('their words'), [undefined, 'their words'])).toBe(true);
    expect(isMadeFor(withHash('the zap of somebody else'), ['my zap', 'their words'])).toBe(false);
    expect(isMadeFor(COFFEE, ['my zap'])).toBe(true); // says nothing about it
    expect(isMadeFor('lnbc', ['my zap'])).toBe(false);
  });

  it('writes sats', () => {
    expect(satsText(1000)).toBe('1 sat');
    expect(satsText(21_000)).toBe('21 sats');
  });
});
