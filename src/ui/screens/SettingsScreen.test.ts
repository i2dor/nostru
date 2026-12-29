import { describe, it, expect, vi } from 'vitest';

vi.mock('../feed/hooks', () => ({ useBlocks: vi.fn(() => []), useMutes: vi.fn(() => []), useProfile: vi.fn(() => ({})) }));
vi.mock('../../core/ndk', () => ({ useNDK: vi.fn(() => ({ ndk: null, connected: false })) }));
vi.mock('../../core/store/relays', () => ({ getSavedRelays: vi.fn(() => Promise.resolve([])), saveRelays: vi.fn(), type: {} }));
vi.mock('../../core/store/settings', () => ({ getOpenIn: vi.fn(() => Promise.resolve('panel')), setOpenIn: vi.fn() }));
vi.mock('../../core/store/theme', () => ({ setTheme: vi.fn(), applyTheme: vi.fn() }));
vi.mock('../../core/store/spamFilter', () => ({ getSpamFilterEnabled: vi.fn(async () => true), setSpamFilterEnabled: vi.fn() }));

import { NDKRelayStatus } from '@nostr-dev-kit/ndk';
import { relayStatusFlags } from './SettingsScreen';

describe('relayStatusFlags', () => {
  const down = { connected: false, connecting: false, authenticated: false };

  it.each(['CONNECTED', 'AUTH_REQUESTED', 'AUTHENTICATING'] as const)('%s -> connected', name => {
    expect(relayStatusFlags(NDKRelayStatus[name])).toEqual({ ...down, connected: true });
  });

  it('AUTHENTICATED -> connected and authenticated', () => {
    expect(relayStatusFlags(NDKRelayStatus.AUTHENTICATED)).toEqual({ ...down, connected: true, authenticated: true });
  });

  it.each(['CONNECTING', 'RECONNECTING', 'FLAPPING'] as const)('%s -> connecting', name => {
    expect(relayStatusFlags(NDKRelayStatus[name])).toEqual({ ...down, connecting: true });
  });

  // the library counts from DISCONNECTING = 0, so 1 is a relay that is down, not one that is connected
  it.each(['DISCONNECTED', 'DISCONNECTING'] as const)('%s -> neither', name => {
    expect(relayStatusFlags(NDKRelayStatus[name])).toEqual(down);
  });

  it('a relay that is not in the pool (-1) -> neither', () => {
    expect(relayStatusFlags(-1)).toEqual(down);
  });
});
