import { describe, it, expect, vi, afterEach } from 'vitest';
import { NDKRelayStatus, type default as NDK } from '@nostr-dev-kit/ndk';
import { keepConnected } from './reconnect';

const relay = (status: NDKRelayStatus) => ({ status, connect: vi.fn(async () => { throw new Error('down'); }) });

describe('keepConnected', () => {
  afterEach(() => { vi.useRealTimers(); });

  it('tries the relays that are down again and again, and leaves the others alone', async () => {
    vi.useFakeTimers();
    const down = relay(NDKRelayStatus.DISCONNECTED);
    const others = [NDKRelayStatus.CONNECTED, NDKRelayStatus.CONNECTING, NDKRelayStatus.RECONNECTING, NDKRelayStatus.AUTHENTICATED].map(relay);
    const ndk = { pool: { relays: new Map([down, ...others].map((r, i) => [`wss://r${i}.test/`, r])) } } as unknown as NDK;
    const stop = keepConnected(ndk);
    await vi.advanceTimersByTimeAsync(61_000);
    expect(down.connect).toHaveBeenCalledTimes(3);
    for (const r of others) expect(r.connect).not.toHaveBeenCalled();
    stop();
    await vi.advanceTimersByTimeAsync(60_000);
    expect(down.connect).toHaveBeenCalledTimes(3);
  });
});
