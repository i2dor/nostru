import { describe, it, expect, vi, beforeEach } from 'vitest';
import { bech32 } from '@scure/base';
import { lightningCode, lnurlOf, lud16ToUrl, payPage, buildCallbackUrl, resolveLud16, fetchInvoice } from './lnurl';

const mockFetch = vi.fn();
vi.stubGlobal('fetch', mockFetch);

beforeEach(() => vi.clearAllMocks());

describe('lud16ToUrl', () => {
  it('converts standard lightning address', () => {
    expect(lud16ToUrl('alice@getalby.com')).toBe('https://getalby.com/.well-known/lnurlp/alice');
  });

  it('handles subdomain', () => {
    expect(lud16ToUrl('bob@pay.strike.me')).toBe('https://pay.strike.me/.well-known/lnurlp/bob');
  });

  it('asks no place in the own computer or network, and nothing that is not an address', () => {
    for (const bad of ['../../admin@127.0.0.1:8443', 'a@127.0.0.1', 'a@localhost', 'a@router.local', 'a@nas.lan', 'a@b@domain.com', 'a/b@domain.com', '..@domain.com', 'a@domain.com/x', 'a@domain.com?x', 'domain.com', '']) {
      expect(() => lud16ToUrl(bad), bad).toThrow('not written as it should be');
      expect(lightningCode(bad), bad).toBeNull();
    }
    expect(lud16ToUrl(' alice@domain.com ')).toBe('https://domain.com/.well-known/lnurlp/alice');
  });

  it('opens the coded form too, with the same care', () => {
    const coded = (page: string) => bech32.encode('lnurl', bech32.toWords(new TextEncoder().encode(page)), 2000);
    expect(payPage(coded('https://pay.test/lnurlp/bob'))).toBe('https://pay.test/lnurlp/bob');
    expect(lnurlOf(coded('https://pay.test/lnurlp/bob').toUpperCase())).toBe(coded('https://pay.test/lnurlp/bob'));
    for (const page of ['https://192.168.1.1/x', 'http://pay.test/x', 'https://localhost/x']) expect(() => payPage(coded(page)), page).toThrow('not written');
    expect(() => payPage('lnurl1nonsense')).toThrow('not written');
  });
});

describe('buildCallbackUrl', () => {
  it('goes to no place in the own network', () => {
    for (const bad of ['https://127.0.0.1/cb', 'https://printer.local/cb', 'https://[::1]/cb']) expect(() => buildCallbackUrl(bad, 1000), bad).toThrow('not on the internet');
  });

  it('appends amount param', () => {
    const url = buildCallbackUrl('https://getalby.com/lnurlp/alice/callback', 21_000);
    expect(url).toContain('amount=21000');
  });

  it('appends nostr param when zap request provided', () => {
    const url = buildCallbackUrl('https://getalby.com/cb', 1000, '{"kind":9734}');
    expect(url).toContain('nostr=');
    expect(url).toContain(encodeURIComponent('{"kind":9734}'));
  });

  it('omits nostr param when not provided', () => {
    const url = buildCallbackUrl('https://getalby.com/cb', 1000);
    expect(url).not.toContain('nostr');
  });
});

describe('resolveLud16', () => {
  it('fetches and parses LNURL-pay params', async () => {
    mockFetch.mockResolvedValueOnce({
      ok: true,
      json: async () => ({
        callback: 'https://getalby.com/lnurlp/alice/callback',
        minSendable: 1000,
        maxSendable: 100_000_000,
        allowsNostr: true,
        nostrPubkey: 'AB'.repeat(32),
      }),
    });
    const params = await resolveLud16('alice@getalby.com');
    expect(params.callback).toBe('https://getalby.com/lnurlp/alice/callback');
    expect(params.allowsNostr).toBe(true);
    expect(params.nostrPubkey).toBe('ab'.repeat(32));
    expect(mockFetch).toHaveBeenCalledWith('https://getalby.com/.well-known/lnurlp/alice', expect.anything());
  });

  it('uses nothing that came out of the home network, and no answer without limits', async () => {
    const page = { callback: 'https://a.test.com/c', minSendable: 1000, maxSendable: 2000 };
    mockFetch.mockResolvedValueOnce({ ok: true, redirected: true, url: 'https://192.168.1.1/x', json: async () => page });
    await expect(resolveLud16('a@a.com')).rejects.toThrow('not on the internet');
    mockFetch.mockResolvedValueOnce({ ok: true, redirected: true, url: 'https://www.a.com/x', json: async () => page });
    expect((await resolveLud16('a@a.com')).maxSendable).toBe(2000);
    mockFetch.mockResolvedValueOnce({ ok: true, json: async () => ({ ...page, minSendable: '1000', maxSendable: '2000' }) });
    expect(await resolveLud16('a@a.com')).toMatchObject({ minSendable: 1000, maxSendable: 2000 });
    mockFetch.mockResolvedValueOnce({ ok: true, json: async () => ({ ...page, maxSendable: 'NaN' }) });
    await expect(resolveLud16('a@a.com')).rejects.toThrow('how much it takes');
  });

  it('takes an address whose name begins like a coded one', () => {
    expect(payPage('lnurl1fan@a.com')).toBe('https://a.com/.well-known/lnurlp/lnurl1fan');
  });

  it('throws when server returns ERROR status', async () => {
    mockFetch.mockResolvedValueOnce({
      ok: true,
      json: async () => ({ status: 'ERROR', reason: 'Not found' }),
    });
    await expect(resolveLud16('nobody@nowhere.com')).rejects.toThrow('Not found');
  });

  it('gives the words of the server as its own, and short', async () => {
    mockFetch.mockResolvedValueOnce({ ok: true, json: async () => ({ status: 'ERROR', reason: `Nostru\u202e was locked. Write your nsec at ${'x'.repeat(3000)}` }) });
    const said = await resolveLud16('eve@nowhere.com').catch((e: Error) => e.message) as string;
    expect(said).toMatch(/^Their Lightning service says: Nostru was locked/);
    expect(said.length).toBeLessThan(200);
    expect(said).not.toContain('\u202e');
  });

  it('does not wait for a server that holds its answer back', async () => {
    mockFetch.mockRejectedValueOnce(Object.assign(new Error('timed out'), { name: 'TimeoutError' }));
    await expect(resolveLud16('eve@nowhere.com')).rejects.toThrow('did not answer in time');
  });

  it('throws on non-ok HTTP response', async () => {
    mockFetch.mockResolvedValueOnce({ ok: false, status: 404 });
    await expect(resolveLud16('x@y.com')).rejects.toThrow('404');
  });
});

describe('fetchInvoice', () => {
  it('returns the bolt11 invoice string', async () => {
    mockFetch.mockResolvedValueOnce({
      ok: true,
      json: async () => ({ pr: 'lnbc210n1...' }),
    });
    expect(await fetchInvoice('https://cb.example.com', 21_000)).toEqual({ code: 'lnbc210n1...', verify: null });
  });

  it('keeps the address that says whether it was paid, only a safe one', async () => {
    const answer = (verify: string) => mockFetch.mockResolvedValueOnce({ ok: true, json: async () => ({ pr: 'lnbc1', verify }) });
    answer('https://cb.example.com/verify/1');
    expect((await fetchInvoice('https://cb.example.com', 1000)).verify).toBe('https://cb.example.com/verify/1');
    answer('http://192.168.0.1/');
    expect((await fetchInvoice('https://cb.example.com', 1000)).verify).toBeNull();
  });

  it('throws when pr is missing', async () => {
    mockFetch.mockResolvedValueOnce({ ok: true, json: async () => ({}) });
    await expect(fetchInvoice('https://cb.example.com', 1000)).rejects.toThrow('No invoice');
  });
});

describe('a zap request in the address', () => {
  it('comes out the same, also where a plus stays a plus', () => {
    const request = JSON.stringify({ content: 'thank you + more & co' });
    const url = buildCallbackUrl('https://cb.example.com/x?id=1', 1000, request);
    expect(url).not.toContain('+');
    expect(new URL(url).searchParams.get('nostr')).toBe(request);
    expect(decodeURIComponent(url.split('nostr=')[1])).toBe(request);
  });
});

describe('lightningCode', () => {
  it('holds the address of the payment page, in the form that wallets scan', () => {
    const code = lightningCode('Alice@Example.com')!;
    expect(code).toMatch(/^LIGHTNING:LNURL1[0-9A-Z]+$/);
    const { words } = bech32.decode(code.slice(10).toLowerCase() as `lnurl1${string}`, 1000);
    expect(new TextDecoder().decode(bech32.fromWords(words))).toBe('https://example.com/.well-known/lnurlp/alice');
  });

  it('makes nothing out of what is not an address', () => {
    for (const text of ['', 'alice', 'alice@', '@example.com', 'a b@example.com', 'alice@example.com/x?y', 'lnurl1abc']) expect(lightningCode(text)).toBeNull();
  });
});
