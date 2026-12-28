import { describe, it, expect, vi, beforeEach } from 'vitest';

vi.mock('light-bolt11-decoder', () => ({ decode: vi.fn() }));

import { checkBolt11Amount } from './bolt11';
import { decode } from 'light-bolt11-decoder';

const mockDecode = vi.mocked(decode);

function makeDecoded(opts: {
  amountMsat?: string | null;
  timestamp?: number;
  expiry?: number;
}) {
  const sections: { name: string; value: unknown; letters: string }[] = [];
  if (opts.timestamp !== undefined)
    sections.push({ name: 'timestamp', value: opts.timestamp, letters: '' });
  if (opts.expiry !== undefined)
    sections.push({ name: 'expiry', value: opts.expiry, letters: '' });
  if (opts.amountMsat !== undefined)
    sections.push({ name: 'amount', value: opts.amountMsat, letters: '' });
  return { sections, expiry: opts.expiry ?? 3600, route_hints: [], paymentRequest: 'test' };
}

const NOW = Math.floor(Date.now() / 1000);

describe('checkBolt11Amount', () => {
  beforeEach(() => { mockDecode.mockReset(); });

  it('accepts invoice with matching amount', () => {
    mockDecode.mockReturnValue(makeDecoded({ amountMsat: '1000', timestamp: NOW - 60, expiry: 3600 }) as never);
    expect(() => checkBolt11Amount('inv', 1000)).not.toThrow();
  });

  it('rejects invoice with wrong amount', () => {
    mockDecode.mockReturnValue(makeDecoded({ amountMsat: '2000', timestamp: NOW - 60, expiry: 3600 }) as never);
    expect(() => checkBolt11Amount('inv', 1000)).toThrow('mismatch');
  });

  it('rejects invoice with no amount', () => {
    mockDecode.mockReturnValue(makeDecoded({ amountMsat: null, timestamp: NOW - 60, expiry: 3600 }) as never);
    expect(() => checkBolt11Amount('inv', 1000)).toThrow('no amount');
  });

  it('rejects expired invoice', () => {
    mockDecode.mockReturnValue(makeDecoded({ amountMsat: '1000', timestamp: 1_000_000, expiry: 60 }) as never);
    expect(() => checkBolt11Amount('inv', 1000)).toThrow('expired');
  });

  it('rejects invalid invoice', () => {
    mockDecode.mockImplementation(() => { throw new Error('invalid'); });
    expect(() => checkBolt11Amount('bad', 1000)).toThrow('Invalid invoice');
  });
});
