import { describe, it, expect, vi, beforeEach } from 'vitest';

vi.mock('./storage', () => ({
  getNwcUri: vi.fn(async () => null),
  setNwcUri: vi.fn(async () => {}),
  clearNwcUri: vi.fn(async () => {}),
}));

vi.mock('./nwc', () => ({
  parseNwcUri: vi.fn((uri: string) => ({ walletPubkey: 'pk', relayUrl: 'wss://r', secretHex: uri })),
  NwcClient: vi.fn(),
}));

import { getNwcUri, setNwcUri, clearNwcUri } from './storage';
import { NwcClient } from './nwc';
import { WalletSession } from './session';

function makeCallbacks() {
  return {
    onUri: vi.fn(),
    onBalance: vi.fn(),
    onConnected: vi.fn(),
  };
}

function makeNwcClient(overrides: Partial<{ connect: () => Promise<void>; getBalance: () => Promise<number>; disconnect: () => void }> = {}) {
  return {
    connect: vi.fn(async () => {}),
    getBalance: vi.fn(async () => 1000),
    disconnect: vi.fn(),
    ...overrides,
  };
}

describe('[2d-06] WalletSession: close() during each await', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('[2d-06] close() after getNwcUri resolves: client never becomes currentClient', async () => {
    let resolveGetUri!: (v: string) => void;
    const getUriProm = new Promise<string>(res => { resolveGetUri = res; });
    vi.mocked(getNwcUri).mockReturnValueOnce(getUriProm as unknown as Promise<string | null>);

    const fakeClient = makeNwcClient();
    vi.mocked(NwcClient).mockImplementation(() => fakeClient as unknown as InstanceType<typeof NwcClient>);

    const session = new WalletSession(makeCallbacks());
    const p = session.loadAndConnect('pubA');

    // close() before getNwcUri resolves, then resolve it
    session.close();
    resolveGetUri('nwc://test-uri');

    await p;
    expect(session.currentClient).toBeNull();
    expect(fakeClient.disconnect).not.toHaveBeenCalled();
  });

  it('[2d-06] close() after client.connect() resolves: old client disconnected, never set as current', async () => {
    vi.mocked(getNwcUri).mockResolvedValueOnce('nwc://test-uri');

    let resolveConnect!: () => void;
    const connectProm = new Promise<void>(res => { resolveConnect = res; });
    const fakeClient = makeNwcClient({ connect: vi.fn(() => connectProm) });
    vi.mocked(NwcClient).mockImplementation(() => fakeClient as unknown as InstanceType<typeof NwcClient>);

    const session = new WalletSession(makeCallbacks());
    const p = session.loadAndConnect('pubA');

    // close() before connect resolves
    await Promise.resolve(); // let getNwcUri await settle
    session.close();
    resolveConnect();

    await p;
    expect(session.currentClient).toBeNull();
    expect(fakeClient.disconnect).toHaveBeenCalled();
  });
});

describe('[2d-07] WalletSession: account switch preserves both URIs', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('[2d-07] disconnect(A) only clears URI for A, not B', async () => {
    vi.mocked(clearNwcUri).mockResolvedValue(undefined);
    vi.mocked(setNwcUri).mockResolvedValue(undefined);

    const session = new WalletSession(makeCallbacks());

    // Connect A
    vi.mocked(getNwcUri).mockResolvedValueOnce('nwc://uri-a');
    const fakeClientA = makeNwcClient();
    vi.mocked(NwcClient).mockImplementationOnce(() => fakeClientA as unknown as InstanceType<typeof NwcClient>);
    await session.loadAndConnect('pubA');

    // Connect B (this closes A's session)
    vi.mocked(getNwcUri).mockResolvedValueOnce('nwc://uri-b');
    const fakeClientB = makeNwcClient();
    vi.mocked(NwcClient).mockImplementationOnce(() => fakeClientB as unknown as InstanceType<typeof NwcClient>);
    session.close();
    await session.loadAndConnect('pubB');

    // Now disconnect A: should only call clearNwcUri('pubA'), not 'pubB'
    await session.disconnect('pubA');

    const clearCalls = vi.mocked(clearNwcUri).mock.calls;
    expect(clearCalls.some(([pk]) => pk === 'pubA')).toBe(true);
    expect(clearCalls.some(([pk]) => pk === 'pubB')).toBe(false);
  });
});
