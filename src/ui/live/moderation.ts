import { useSyncExternalStore } from 'react';
import { NOTHING_HIDDEN, type Hidden } from '../../core/live/hidden';

// What the host of the live that is open hid from its chat, for everyone who watches
let live = '';
let hidden: Hidden = NOTHING_HIDDEN;
const watchers = new Set<() => void>();

export function setHidden(address: string, now: Hidden): void {
  live = address;
  hidden = now;
  for (const tell of watchers) tell();
}

const watch = (tell: () => void) => { watchers.add(tell); return () => { watchers.delete(tell); }; };

export const useHidden = (address: string | undefined): Hidden => {
  const now = useSyncExternalStore(watch, () => hidden);
  return address === live ? now : NOTHING_HIDDEN;
};
