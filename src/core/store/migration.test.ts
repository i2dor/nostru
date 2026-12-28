import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

const PUBKEY = 'aa'.repeat(32);

// Storage mock
const store: Record<string, unknown> = {};
const storageMock = {
  get: vi.fn(async (keys: string | string[]) => {
    const ks = typeof keys === 'string' ? [keys] : keys;
    return Object.fromEntries(ks.filter(k => k in store).map(k => [k, store[k]]));
  }),
  set: vi.fn(async (obj: Record<string, unknown>) => { Object.assign(store, obj); }),
  remove: vi.fn(async (keys: string | string[]) => {
    const ks = typeof keys === 'string' ? [keys] : keys;
    for (const k of ks) delete store[k];
  }),
};

// navigator.locks mock - calls the callback immediately (no actual locking needed in unit tests)
const locksMock = {
  request: vi.fn((_name: string, cb: () => Promise<void>) => cb()),
};

vi.stubGlobal('chrome', { storage: { local: storageMock } });
vi.stubGlobal('navigator', { locks: locksMock });

import { runMigrationIfNeeded } from './migration';

function resetStore(state: Record<string, unknown> = {}) {
  for (const k of Object.keys(store)) delete store[k];
  Object.assign(store, state);
}

describe('runMigrationIfNeeded', () => {
  beforeEach(() => { resetStore(); vi.clearAllMocks(); });

  it('no-ops for null pubkey', async () => {
    await runMigrationIfNeeded(null);
    expect(storageMock.get).not.toHaveBeenCalled();
  });

  it('copies flat mutes to per-account key and sets marker', async () => {
    resetStore({ mutes: ['aaa', 'bbb'] });
    await runMigrationIfNeeded(PUBKEY);
    expect(store[`mutes:${PUBKEY}`]).toEqual(['aaa', 'bbb']);
    expect(store['nostru:migrated:v1']).toBe(PUBKEY);
    expect(store['mutes']).toBeUndefined();
  });

  it('never overwrites existing per-account key (no-overwrite rule)', async () => {
    resetStore({
      mutes: ['new-value'],
      [`mutes:${PUBKEY}`]: ['existing-value'],
    });
    await runMigrationIfNeeded(PUBKEY);
    expect(store[`mutes:${PUBKEY}`]).toEqual(['existing-value']);
  });

  it('[interrupted migration+restart] marker set but flat keys still present - cleans up flat keys', async () => {
    // Simulates interrupted migration: marker was written but remove(FLAT_KEYS) never ran.
    // On restart, the already-migrated path runs and removes remaining flat keys.
    resetStore({
      'nostru:migrated:v1': PUBKEY,
      mutes: ['stale-mute'],
      pins: ['stale-pin'],
    });
    await runMigrationIfNeeded(PUBKEY);
    expect(store['mutes']).toBeUndefined();
    expect(store['pins']).toBeUndefined();
    // per-account keys untouched (they may already exist from the first partial run)
  });

  it('[two surfaces migrate simultaneously] lock is requested (serialization contract)', async () => {
    resetStore({ mutes: ['x'] });
    await runMigrationIfNeeded(PUBKEY);
    expect(locksMock.request).toHaveBeenCalledWith('nostru:migration', expect.any(Function));
  });

  it('[two surfaces migrate simultaneously] second call is idempotent (marker guard)', async () => {
    resetStore({ mutes: ['x'] });
    await runMigrationIfNeeded(PUBKEY);
    // First call sets marker
    const setCallCount = storageMock.set.mock.calls.length;

    // Simulate second surface running (marker already set)
    storageMock.set.mockClear();
    await runMigrationIfNeeded(PUBKEY);
    // Second call only does remove (cleanup), not set
    expect(storageMock.set).not.toHaveBeenCalled();
    // Lock was requested both times
    expect(locksMock.request).toHaveBeenCalledTimes(setCallCount > 0 ? 2 : 2);
  });

  it('is non-fatal when navigator.locks throws', async () => {
    locksMock.request.mockRejectedValueOnce(new Error('lock unavailable'));
    resetStore({ mutes: ['x'] });
    // Should not throw
    await expect(runMigrationIfNeeded(PUBKEY)).resolves.toBeUndefined();
  });

  it('skips flat key with no value', async () => {
    resetStore({ mutes: ['x'] }); // no pins, no blocks, etc.
    await runMigrationIfNeeded(PUBKEY);
    expect(store[`pins:${PUBKEY}`]).toBeUndefined();
    expect(store[`blocks:${PUBKEY}`]).toBeUndefined();
  });
});

describe('[2d-09] two parallel migrations with real queuing lock', () => {
  beforeEach(() => {
    resetStore({ mutes: ['first-mute'], blocks: ['first-block'] });
    vi.clearAllMocks();
    // Replace immediate lock with a queuing lock that serializes calls
    let queue = Promise.resolve();
    locksMock.request.mockImplementation((_name: string, cb: () => Promise<void>) => {
      const result = queue.then(() => cb());
      queue = result.catch(() => {});
      return result;
    });
  });

  afterEach(() => {
    // Restore immediate lock for other tests
    locksMock.request.mockImplementation((_name: string, cb: () => Promise<void>) => cb());
  });

  it('[2d-09] second migration does not overwrite first result', async () => {
    const p1 = runMigrationIfNeeded(PUBKEY);
    const p2 = runMigrationIfNeeded(PUBKEY);
    await Promise.all([p1, p2]);

    // The per-account key should have the value from the first migration
    expect(store[`mutes:${PUBKEY}`]).toEqual(['first-mute']);
    // Flat key removed
    expect(store['mutes']).toBeUndefined();
  });
});

describe('[2d-10] migration: remove fails after set, then correct retry', () => {
  beforeEach(() => {
    resetStore({ mutes: ['val'] });
    vi.clearAllMocks();
    // Restore immediate lock
    locksMock.request.mockImplementation((_name: string, cb: () => Promise<void>) => cb());
    // Make remove fail on first call only
    storageMock.remove.mockImplementationOnce(async () => { throw new Error('remove failed'); });
  });

  it('[2d-10] remove fails after set; on retry the marker triggers cleanup of remaining flat keys', async () => {
    // First run: set succeeds, remove fails (throws)
    await runMigrationIfNeeded(PUBKEY).catch(() => {});
    // After set, marker should be set
    expect(store['nostru:migrated:v1']).toBe(PUBKEY);
    // Flat key still present (remove failed)
    expect(store['mutes']).toBeDefined();

    // Second run: marker is set, should take the cleanup path and remove remaining flat keys
    // remove no longer fails (mockImplementationOnce already consumed)
    await runMigrationIfNeeded(PUBKEY);
    expect(store['mutes']).toBeUndefined();
  });
});
