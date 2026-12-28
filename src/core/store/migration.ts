// Migration: flat keys -> per-account keys.
// - navigator.locks prevents concurrent panel/tab/background races.
// - Per-account key is never overwritten if it already exists.
// - Failure is non-fatal: the app still loads.

const MARKER_KEY = 'nostru:migrated:v1';
const FLAT_KEYS = ['mutes', 'blocks', 'bookmarks', 'pins', 'nwcUri', 'notif_last_seen', 'composer_draft'];

function perAccountKey(base: string, pubkey: string): string {
  return `${base}:${pubkey}`;
}

async function migrate(activePubkey: string): Promise<void> {
  const marker = await chrome.storage.local.get(MARKER_KEY);
  if (marker[MARKER_KEY]) {
    // Already migrated for some account; clean up any leftover flat keys.
    const remaining = await chrome.storage.local.get(FLAT_KEYS);
    const toRemove = FLAT_KEYS.filter(k => remaining[k] !== undefined);
    if (toRemove.length > 0) await chrome.storage.local.remove(toRemove);
    return;
  }

  const data = await chrome.storage.local.get(FLAT_KEYS);
  const perAccountKeys = FLAT_KEYS.map(k => perAccountKey(k, activePubkey));
  const existing = await chrome.storage.local.get(perAccountKeys);

  // Build new entries: only for flat keys that have data AND whose per-account key is not set yet
  const newEntries: Record<string, unknown> = { [MARKER_KEY]: activePubkey };
  for (const flatKey of FLAT_KEYS) {
    if (data[flatKey] !== undefined) {
      const pk = perAccountKey(flatKey, activePubkey);
      if (existing[pk] === undefined) {
        newEntries[pk] = data[flatKey];
      }
    }
  }

  await chrome.storage.local.set(newEntries);
  await chrome.storage.local.remove(FLAT_KEYS);
}

export async function runMigrationIfNeeded(activePubkey: string | null): Promise<void> {
  if (!activePubkey) return;

  try {
    await navigator.locks.request('nostru:migration', () => migrate(activePubkey));
  } catch {
    // Migration failure is non-fatal; app continues with whatever state exists.
  }
}
