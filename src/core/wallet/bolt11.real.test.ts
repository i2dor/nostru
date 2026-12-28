import { describe, it, expect, vi, afterEach } from 'vitest';
import { checkBolt11Amount } from './bolt11';

// BOLT11 spec test vectors (https://github.com/lightning/bolts/blob/master/11-payment-encoding.md)
// These use the real decoder without vi.mock.

// 2500 uBTC = 250,000,000 msat; timestamp=1496314658; explicit expiry=60s
const INVOICE_250K_MSAT =
  'lnbc2500u1pvjluezpp5qqqsyqcyq5rqwzqfqqqsyqcyq5rqwzqfqqqsyqcyq5rqwzqfqypqdq5xysxxatsyp3k7enxv4jsxqzpuaztrnwngzn3kdzw5hydlzf03qdgm2hdq27cqv3agm2awhz5se903vruatfhq77w3ls4evs3ch9zw97j25emudupq63nyw24cg27h2rspfj9srp';

// No amount; timestamp=1496314658
const INVOICE_NO_AMOUNT =
  'lnbc1pvjluezpp5qqqsyqcyq5rqwzqfqqqsyqcyq5rqwzqfqqqsyqcyq5rqwzqfqypqdpl2pkx2ctnv5sxxmmwwd5kgetjypeh2ursdae8g6twvus8g6rfwvs8qun0dfjkxaq8rkx3yf5tcsyz3d73gafnh3cax9rn449d9p5uxz9ezhhypd0elx87sjle52x86fux2ypatgddc6k63n7erqz25le42c4u4ecky03ylcqca784w';

const TS = 1496314658; // invoice timestamp in both vectors

afterEach(() => { vi.restoreAllMocks(); });

describe('checkBolt11Amount (real decoder)', () => {
  it('accepts invoice when amount matches and not expired', () => {
    vi.spyOn(Date, 'now').mockReturnValue((TS + 10) * 1000); // 10 s after, within 60 s expiry
    expect(() => checkBolt11Amount(INVOICE_250K_MSAT, 250_000_000)).not.toThrow();
  });

  it('throws amount mismatch when expected amount differs', () => {
    vi.spyOn(Date, 'now').mockReturnValue((TS + 10) * 1000); // 10 s after, within 60 s expiry
    expect(() => checkBolt11Amount(INVOICE_250K_MSAT, 100_000_000))
      .toThrow(/amount mismatch/i);
  });

  it('throws for invoice with no amount', () => {
    vi.spyOn(Date, 'now').mockReturnValue((TS + 100) * 1000);
    expect(() => checkBolt11Amount(INVOICE_NO_AMOUNT, 250_000_000))
      .toThrow(/no amount/i);
  });

  it('throws for expired invoice', () => {
    vi.spyOn(Date, 'now').mockReturnValue((TS + 61) * 1000); // past 60 s expiry
    expect(() => checkBolt11Amount(INVOICE_250K_MSAT, 250_000_000))
      .toThrow(/expired/i);
  });
});
