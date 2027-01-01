import { createContext, useCallback, useEffect, useState } from 'react';
import { readMoment, showMoment } from '../../core/pages/moments';

// What a moment such as 12:34 in a comment does. null: there is no video next to it, and it is only text.
export const MomentContext = createContext<((seconds: number) => void) | null>(null);

const LOOKS_MS = [0, 2500, 6000]; // players come after the page

// The video on the open page, when it has one
export function useVideoOn(tabId: number | undefined, address: string | undefined): { has: boolean; read: () => Promise<number | null>; show: ((seconds: number) => void) | null } {
  const [has, setHas] = useState(false);
  useEffect(() => {
    setHas(false);
    if (tabId === undefined || !address) return;
    let gone = false;
    const timers = LOOKS_MS.map(ms => setTimeout(() => { void readMoment(tabId).then(at => { if (!gone && at !== null) setHas(true); }); }, ms));
    return () => { gone = true; timers.forEach(clearTimeout); };
  }, [tabId, address]);
  const read = useCallback(async () => (tabId === undefined ? null : readMoment(tabId)), [tabId]);
  const show = useCallback((seconds: number) => { if (tabId !== undefined) void showMoment(tabId, seconds); }, [tabId]);
  return { has, read, show: has ? show : null };
}
