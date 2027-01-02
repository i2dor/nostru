import { describe, it, expect, vi, beforeEach } from 'vitest';
import { nip04 } from 'nostr-tools';
import { NoAnswerError, parseNwcUri, NwcClient } from './nwc';

// --- module mocks ---

vi.mock('@noble/hashes/utils.js', () => ({
  hexToBytes: vi.fn(() => new Uint8Array(32)),
}));

vi.mock('nostr-tools', () => ({
  getPublicKey: vi.fn(() => 'clientpubkey'),
  nip04: {
    encrypt: vi.fn(async () => 'ENCRYPTED'),
    decrypt: vi.fn(async () => JSON.stringify({ result_type: 'get_balance', result: { balance: 21_000_000 } })),
  },
}));

const mockStop = vi.fn();
const mockSign = vi.fn().mockResolvedValue(undefined);
const mockPublish = vi.fn();
let capturedEventHandler: ((ev: { content: string }) => void) | null = null;
const mockSubscribe = vi.fn(() => ({
  on: (ev: string, fn: (e: { content: string }) => void) => { if (ev === 'event') capturedEventHandler = fn; },
  stop: mockStop,
}));

vi.mock('../ndk/instance', () => ({
  createWalletNDK: vi.fn(() => ({ connect: vi.fn().mockResolvedValue(undefined), subscribe: mockSubscribe })),
}));
vi.mock('./invoice', () => ({ isPaidBy: (code: string, preimage: string) => preimage === `proof of ${code}` }));

vi.mock('@nostr-dev-kit/ndk', () => ({
  NDKEvent: vi.fn(function () {
    return { id: 'reqid', content: '', tags: [], sign: mockSign, publish: mockPublish };
  }),
}));

const mockNip04Decrypt = vi.mocked(nip04.decrypt);
const mockNip04Encrypt = vi.mocked(nip04.encrypt);

// Fire the subscription event after publish resolves
function setupPublishWithResponse(decryptedJson: object) {
  mockNip04Decrypt.mockResolvedValueOnce(JSON.stringify(decryptedJson));
  mockPublish.mockImplementationOnce(async () => {
    queueMicrotask(() => capturedEventHandler?.({ content: 'ENCRYPTED' }));
  });
}

const WALLET = 'aa'.repeat(32), SECRET = 'bb'.repeat(32);
const VALID_URI = `nostr+walletconnect://${WALLET}?relay=wss://relay.example.com&secret=${SECRET}&lud16=alice@domain.com`;

// -------------------- parseNwcUri --------------------

describe('parseNwcUri', () => {
  it('parses all fields from a valid URI', () => {
    const info = parseNwcUri(VALID_URI);
    expect(info.walletPubkey).toBe(WALLET);
    expect(info.relayUrl).toBe('wss://relay.example.com');
    expect(info.secretHex).toBe(SECRET);
    expect(info.lud16).toBe('alice@domain.com');
  });

  it('lud16 is undefined when not present', () => {
    const info = parseNwcUri(`nostr+walletconnect://${WALLET}?relay=ws://umbrel.local:4848&secret=${SECRET}`);
    expect(info.lud16).toBeUndefined();
  });

  it('refuses what is not complete', () => {
    for (const uri of [VALID_URI.slice(0, -40), VALID_URI.replace(WALLET, 'walletpubkey'), VALID_URI.replace('wss:', 'https:'), VALID_URI.replace('wss://relay', 'relay')]) {
      if (!uri.includes('secret=')) continue;
      expect(() => parseNwcUri(uri)).toThrow('not complete');
    }
  });

  it('throws on wrong scheme', () => {
    expect(() => parseNwcUri('lightning:abc')).toThrow('Invalid NWC URI');
  });

  it('throws when relay is missing', () => {
    expect(() => parseNwcUri('nostr+walletconnect://wpk?secret=ss')).toThrow('missing relay');
  });

  it('throws when secret is missing', () => {
    expect(() => parseNwcUri('nostr+walletconnect://wpk?relay=wss://r.com')).toThrow('missing secret');
  });
});

// -------------------- NwcClient --------------------

describe('NwcClient', () => {
  let client: NwcClient;

  beforeEach(() => {
    vi.clearAllMocks();
    capturedEventHandler = null;
    client = new NwcClient(parseNwcUri(VALID_URI));
  });

  it('getBalance converts msats to sats', async () => {
    setupPublishWithResponse({ result_type: 'get_balance', result: { balance: 21_000_000 } });
    const sats = await client.getBalance();
    expect(sats).toBe(21_000);
  });

  it('payInvoice returns the preimage', async () => {
    setupPublishWithResponse({ result_type: 'pay_invoice', result: { preimage: 'proof of lnbc1...' } });
    const preimage = await client.payInvoice('lnbc1...');
    expect(preimage).toBe('proof of lnbc1...');
  });

  it('believes that it is paid only with the proof of this very invoice', async () => {
    for (const result of [{}, { preimage: '' }, { preimage: 'proof of another' }, { preimage: 5 }]) {
      setupPublishWithResponse({ result_type: 'pay_invoice', result });
      await expect(client.payInvoice('lnbc1...')).rejects.toBeInstanceOf(NoAnswerError);
    }
  });

  it('waits on when a relay sends the answer to something else', async () => {
    mockNip04Decrypt
      .mockResolvedValueOnce(JSON.stringify({ result_type: 'get_balance', error: { code: 'QUOTA_EXCEEDED', message: 'old' } }))
      .mockResolvedValueOnce(JSON.stringify({ result_type: 'pay_invoice', result: { preimage: 'proof of lnbc1...' } }));
    mockPublish.mockImplementationOnce(async () => {
      queueMicrotask(() => { capturedEventHandler?.({ content: 'ENCRYPTED' }); capturedEventHandler?.({ content: 'ENCRYPTED' }); });
    });
    expect(await client.payInvoice('lnbc1...')).toBe('proof of lnbc1...');
  });

  it('tells no answer apart from a no', async () => {
    mockPublish.mockRejectedValueOnce(new Error('no relay'));
    await expect(client.payInvoice('lnbc1...')).rejects.toBeInstanceOf(NoAnswerError);
    const refusedWith = (code: string) => {
      setupPublishWithResponse({ result_type: 'pay_invoice', error: { code, message: 'no' } });
      return client.payInvoice('lnbc1...').catch((e: unknown) => e instanceof NoAnswerError);
    };
    expect(await refusedWith('INSUFFICIENT_BALANCE')).toBe(false);
    // The wallet may have sent it before it ran into trouble
    for (const code of ['PAYMENT_FAILED', 'INTERNAL', 'OTHER', 'UNKNOWN']) expect(await refusedWith(code)).toBe(true);
  });

  it('waits a minute for a payment', async () => {
    vi.useFakeTimers();
    try {
      mockPublish.mockResolvedValueOnce(undefined);
      let end: unknown = null;
      void client.payInvoice('lnbc1...').catch((e: unknown) => { end = e; });
      await vi.advanceTimersByTimeAsync(59_000);
      expect(end).toBeNull();
      await vi.advanceTimersByTimeAsync(2000);
      expect(end).toBeInstanceOf(NoAnswerError);
    } finally {
      vi.useRealTimers();
    }
  });

  it('throws when NWC returns error response', async () => {
    mockNip04Decrypt.mockResolvedValueOnce(
      JSON.stringify({ result_type: 'pay_invoice', error: { code: 'INSUFFICIENT_BALANCE', message: 'not enough sats' } })
    );
    mockPublish.mockImplementationOnce(async () => {
      queueMicrotask(() => capturedEventHandler?.({ content: 'ENCRYPTED' }));
    });
    await expect(client.payInvoice('lnbc1...')).rejects.toThrow('not enough sats');
  });

  it('encrypts the request to walletPubkey', async () => {
    setupPublishWithResponse({ result_type: 'get_balance', result: { balance: 0 } });
    await client.getBalance();
    expect(mockNip04Encrypt).toHaveBeenCalledWith(SECRET, WALLET, expect.stringContaining('get_balance'));
  });
});
