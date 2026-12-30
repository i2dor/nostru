import { endSession } from './keys/session';
import { getLockAfter } from './store/settings';

export async function watchIdle(): Promise<void> {
  const minutes = await getLockAfter();
  if (minutes > 0) chrome.idle.setDetectionInterval(minutes * 60);
}

// Locks once nobody has touched the computer for the chosen time, or its screen is locked.
// 'later' means that a payment scan is running: it needs the key, so it may finish first.
export async function lockIfIdle(busy: boolean): Promise<'locked' | 'later' | 'no'> {
  const minutes = await getLockAfter();
  if (minutes === 0) return 'no';
  if (await chrome.idle.queryState(minutes * 60) === 'active') return 'no';
  if (busy) return 'later';
  await endSession();
  return 'locked';
}
