import { describe, it, expect, vi, beforeEach } from 'vitest';

type FakeEvent = {
  kind: number;
  content: string;
  tags: string[][];
  pubkey: string;
  id: string;
  sig: string;
  created_at: number;
  sign: ReturnType<typeof vi.fn>;
  rawEvent: ReturnType<typeof vi.fn>;
};

let signPubkey = '';

vi.mock('@nostr-dev-kit/ndk', () => {
  const NDKEvent = vi.fn().mockImplementation((_ndk: unknown, init: { kind: number; content: string; tags: string[][] }) => {
    const ev: FakeEvent = {
      kind: init?.kind ?? 0,
      content: init?.content ?? '',
      tags: init?.tags ?? [],
      pubkey: '',
      id: 'fake-id',
      sig: 'fake-sig',
      created_at: Math.floor(Date.now() / 1000),
      sign: vi.fn().mockImplementation(function (this: FakeEvent) { this.pubkey = signPubkey; }),
      rawEvent: vi.fn().mockImplementation(function (this: FakeEvent) {
        return { kind: this.kind, content: this.content, tags: this.tags, pubkey: this.pubkey, id: this.id, sig: this.sig, created_at: this.created_at };
      }),
    };
    return ev;
  });
  return { default: class NDK {}, NDKEvent };
});

const fetchMock = vi.fn();
vi.stubGlobal('fetch', fetchMock);

import { checkName, claimName, releaseName, PubkeyTakenError, NotOwnerError, NostruNetError } from './nostruNet';
import type NDK from '@nostr-dev-kit/ndk';

const PUBKEY = 'a'.repeat(64);
const PUBKEY2 = 'b'.repeat(64);
const ndk = {} as NDK;

function okFetch(body: unknown) {
  return { ok: true, json: () => Promise.resolve(body) };
}
function errFetch(body: unknown) {
  return { ok: false, json: () => Promise.resolve(body) };
}

function decodeAuth(headers: Record<string, string>): { tags: string[][] } {
  return JSON.parse(atob((headers['Authorization'] ?? '').replace('Nostr ', ''))) as { tags: string[][] };
}

describe('nostruNet', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    signPubkey = PUBKEY;
  });

  describe('checkName', () => {
    it('calls GET /check?name=... and returns server response', async () => {
      fetchMock.mockResolvedValueOnce(okFetch({ available: true, name: 'alice' }));
      const result = await checkName('alice');
      expect(result.available).toBe(true);
      expect(result.name).toBe('alice');
      const url = fetchMock.mock.calls[0][0] as string;
      expect(url).toContain('/check?name=alice');
      expect(url).toContain('nostru.net');
    });

    it('throws "Could not reach nostru.net" when fetch rejects', async () => {
      fetchMock.mockRejectedValueOnce(new Error('network failure'));
      const err = await checkName('alice').catch(e => e);
      expect(err).toBeInstanceOf(NostruNetError);
      expect((err as NostruNetError).message).toBe('Could not reach nostru.net. Try again.');
    });

    it('throws "Could not reach nostru.net" when response is not JSON', async () => {
      fetchMock.mockResolvedValueOnce({ ok: true, json: () => Promise.reject(new SyntaxError('invalid json')) });
      const err = await checkName('alice').catch(e => e);
      expect(err).toBeInstanceOf(NostruNetError);
      expect((err as NostruNetError).message).toBe('Could not reach nostru.net. Try again.');
    });
  });

  describe('claimName', () => {
    it('sends POST with Authorization containing u, method and payload tags', async () => {
      fetchMock.mockResolvedValueOnce(okFetch({ ok: true }));
      await claimName(ndk, 'alice', PUBKEY);

      const [url, opts] = fetchMock.mock.calls[0] as [string, RequestInit];
      expect(opts.method).toBe('POST');
      expect(url).toBe('https://nostru.net/claim');

      const ev = decodeAuth((opts.headers as Record<string, string>));
      const uTag = ev.tags.find(t => t[0] === 'u');
      const methodTag = ev.tags.find(t => t[0] === 'method');
      const payloadTag = ev.tags.find(t => t[0] === 'payload');
      expect(uTag?.[1]).toBe('https://nostru.net/claim');
      expect(methodTag?.[1]).toBe('POST');
      expect(payloadTag?.[1]).toMatch(/^[0-9a-f]{64}$/);
    });

    it('rejects when signed pubkey does not match expected pubkey', async () => {
      signPubkey = PUBKEY2;
      await expect(claimName(ndk, 'alice', PUBKEY)).rejects.toThrow('Signed with the wrong key');
      expect(fetchMock).not.toHaveBeenCalled();
    });

    it('throws PubkeyTakenError with owned name on 409 pubkey_taken', async () => {
      fetchMock.mockResolvedValueOnce(errFetch({ error: 'Already has bob', code: 'pubkey_taken', owned: 'bob' }));
      const err = await claimName(ndk, 'alice', PUBKEY).catch(e => e);
      expect(err).toBeInstanceOf(PubkeyTakenError);
      expect((err as PubkeyTakenError).owned).toBe('bob');
    });

    it('throws NostruNetError with server message on generic error', async () => {
      fetchMock.mockResolvedValueOnce(errFetch({ error: 'Name taken', code: 'name_taken' }));
      const err = await claimName(ndk, 'alice', PUBKEY).catch(e => e);
      expect(err).toBeInstanceOf(NostruNetError);
      expect((err as NostruNetError).message).toBe('Name taken');
    });
  });

  describe('releaseName', () => {
    it('sends DELETE with method tag DELETE in Authorization', async () => {
      fetchMock.mockResolvedValueOnce(okFetch({ ok: true }));
      await releaseName(ndk, 'alice', PUBKEY);

      const [url, opts] = fetchMock.mock.calls[0] as [string, RequestInit];
      expect(opts.method).toBe('DELETE');
      expect(url).toBe('https://nostru.net/claim');

      const ev = decodeAuth((opts.headers as Record<string, string>));
      const methodTag = ev.tags.find(t => t[0] === 'method');
      expect(methodTag?.[1]).toBe('DELETE');
    });

    it('throws NotOwnerError on 409 not_owner', async () => {
      fetchMock.mockResolvedValueOnce(errFetch({ error: 'Not owner', code: 'not_owner' }));
      await expect(releaseName(ndk, 'alice', PUBKEY)).rejects.toThrow(NotOwnerError);
    });
  });
});
