import { describe, it, expect, vi, beforeEach } from 'vitest';

const { relays, mockSignInPolicy, mockSignIn, MockNDK, MockSigner } = vi.hoisted(() => {
  const relays = new Map<string, { url: string }>();
  const mockSignInPolicy = vi.fn();
  const mockSignIn = vi.fn(() => mockSignInPolicy);
  const MockNDK = vi.fn(function (this: Record<string, unknown>, options: { signer: unknown; explicitRelayUrls: string[] }) {
    this.pool = {
      relays,
      addRelay: (relay: { url: string }) => { relays.set(relay.url, relay); },
      temporaryRelayTimers: new Map(),
      getRelay: (url: string) => { const relay = { url: `${url}/` }; relays.set(relay.url, relay); return relay; },
      removeRelay: (url: string) => relays.delete(url),
    };
    this.signer = options.signer;
    this.explicitRelayUrls = options.explicitRelayUrls;
    this.addExplicitRelay = vi.fn();
    this.subManager = { dispatchEvent: vi.fn() };
    this.relayAuthDefaultPolicy = undefined;
  });
  const MockSigner = vi.fn(function (this: Record<string, unknown>, hex: string) {
    this.hex = hex;
  });
  return { relays, mockSignInPolicy, mockSignIn, MockNDK, MockSigner };
});

vi.mock('@nostr-dev-kit/ndk', () => ({
  default: MockNDK,
  NDKPrivateKeySigner: MockSigner,
  NDKRelayAuthPolicies: { signIn: mockSignIn },
}));

vi.mock('./config', () => ({ DEFAULT_RELAYS: ['wss://relay.example.com'] }));

import { addOwnRelay, createNDK, createWalletNDK, holdRelays } from './instance';

const PRIV = '0000000000000000000000000000000000000000000000000000000000000001';

describe('createNDK', () => {
  beforeEach(() => { vi.clearAllMocks(); relays.clear(); });

  it('signs in only at the relays of the user, and only with a key that is here', () => {
    const [own, other] = [{ url: 'wss://a.example.com/' }, { url: 'wss://b.example.com/' }] as { url: string; authPolicy?: unknown }[];
    relays.set(own.url, own).set(other.url, other);
    const ndk = createNDK(PRIV, ['wss://a.example.com']);
    expect(mockSignIn).toHaveBeenCalledWith({ ndk });
    expect(own.authPolicy).toBe(mockSignInPolicy);
    expect(other.authPolicy).toBeUndefined();
    expect(ndk.relayAuthDefaultPolicy).toBeUndefined();
    addOwnRelay(ndk, 'wss://b.example.com');
    expect(other.authPolicy).toBe(mockSignInPolicy);
    mockSignIn.mockClear();
    createNDK({} as never, ['wss://a.example.com']);
    expect(mockSignIn).not.toHaveBeenCalled();
  });

  it('checks every signature, however long a relay is open', () => {
    createNDK(PRIV);
    const options = (MockNDK.mock.calls as unknown as { validationRatioFn: () => number }[][])[0][0];
    expect(options).toMatchObject({ initialValidationRatio: 1, lowestValidationRatio: 1 });
    expect(options.validationRatioFn()).toBe(1);
  });

  it('goes to the relays of the user wherever they are, and to those that others name only on the internet', () => {
    const ndk = createNDK(PRIV, ['ws://192.168.1.5:7777']);
    const { relayConnectionFilter: may } = (MockNDK.mock.calls as unknown as { relayConnectionFilter: (url: string) => boolean }[][])[0][0];
    expect(['ws://192.168.1.5:7777/', 'wss://a.example.com', 'ws://192.168.1.6/', 'wss://localhost', 'wss://10.0.0.1/', 'nonsense'].map(may)).toEqual([true, true, false, false, false, false]);
    addOwnRelay(ndk, 'ws://192.168.1.6');
    expect(may('ws://192.168.1.6/')).toBe(true);
  });

  it('opens only so many relays that other people name, and always those of the user', () => {
    const ndk = createNDK(PRIV, ['wss://own.example.com']);
    for (let i = 0; i < 300; i++) ndk.pool.addRelay({ url: `wss://r${i}.example.com/` } as never);
    expect(relays.size).toBe(120);
    ndk.pool.addRelay({ url: 'wss://own.example.com/' } as never);
    expect(relays.has('wss://own.example.com/')).toBe(true);
  });

  it('asks nobody but the relay of the wallet about the wallet', () => {
    createWalletNDK(PRIV, 'wss://wallet.example.com');
    expect(MockNDK).toHaveBeenCalledWith(expect.objectContaining({ explicitRelayUrls: ['wss://wallet.example.com'], enableOutboxModel: false, autoConnectUserRelays: false, lowestValidationRatio: 1 }));
  });

  it('passes provided relay URLs to NDK constructor', () => {
    const urls = ['wss://a.example.com', 'wss://b.example.com'];
    createNDK(PRIV, urls);
    expect(MockNDK).toHaveBeenCalledWith(
      expect.objectContaining({ explicitRelayUrls: urls }),
    );
  });

  it('falls back to DEFAULT_RELAYS when no URLs provided', () => {
    createNDK(PRIV);
    expect(MockNDK).toHaveBeenCalledWith(
      expect.objectContaining({ explicitRelayUrls: ['wss://relay.example.com'] }),
    );
  });

  it('enables outbox model', () => {
    createNDK(PRIV);
    expect(MockNDK).toHaveBeenCalledWith(
      expect.objectContaining({ enableOutboxModel: true }),
    );
  });
});

describe('holdRelays', () => {
  beforeEach(() => relays.clear());
  type Timers = { temporaryRelayTimers: Map<string, unknown> };

  it('keeps a relay until the last one lets go of it', () => {
    const ndk = createNDK(PRIV, ['wss://own.example.com']);
    const first = holdRelays(ndk, ['wss://live.example.com']);
    const second = holdRelays(ndk, ['wss://live.example.com/']);
    first();
    first();
    expect(relays.has('wss://live.example.com/')).toBe(true);
    second();
    expect(relays.has('wss://live.example.com/')).toBe(false);
  });

  it('stops the clock of a relay that NDK would leave, and never takes away one of the user', () => {
    const ndk = createNDK(PRIV, ['wss://own.example.com']);
    relays.set('wss://own.example.com/', { url: 'wss://own.example.com/' }).set('wss://live.example.com/', { url: 'wss://live.example.com/' });
    const timers = (ndk.pool as unknown as Timers).temporaryRelayTimers.set('wss://live.example.com/', setTimeout(() => {}, 1));
    const done = holdRelays(ndk, ['wss://own.example.com', 'wss://live.example.com']);
    expect(timers.size).toBe(0);
    done();
    expect(Array.from(relays.keys())).toEqual(['wss://own.example.com/']);
  });
});
