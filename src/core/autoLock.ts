import { endSession } from './keys/session';
import { getLockAfter } from './store/settings';

export async function watchIdle(): Promise<void> {
  const minutes = await getLockAfter();
  if (minutes > 0) chrome.idle.setDetectionInterval(minutes * 60);
}

// Locks once nobody has touched the computer for the chosen time, or its screen is locked.
// 'later' means that a payment scan is running: it needs the key, so it may finish first.
// onAir: the user is live and may talk for long without touching anything. A locked screen still counts.
export async function lockIfIdle(busy: boolean, onAir: () => Promise<boolean> = async () => false): Promise<'locked' | 'later' | 'no'> {
  const minutes = await getLockAfter();
  if (minutes === 0) return 'no';
  const state = await chrome.idle.queryState(minutes * 60);
  if (state === 'active') return 'no';
  if (busy || (state === 'idle' && await onAir())) return 'later';
  await endSession();
  return 'locked';
}
