import { useCallback, useEffect, useRef, useState } from 'react';
import { onClip, takeClip, type Clip } from '../../core/clip/clip';

// The clip that was made for this side panel or tab, once the account is open. `arrived` runs with each new one.
export function useClip(narrow: boolean, arrived: () => void): { clip: Clip | null; done: () => void } {
  const [clip, setClip] = useState<Clip | null>(null);
  const onArrival = useRef(arrived);
  onArrival.current = arrived;

  useEffect(() => {
    const look = async () => {
      if (!narrow && document.visibilityState !== 'visible') return; // another tab with Nostru may be the one
      const windowId = narrow ? (await chrome.windows.getCurrent()).id : undefined;
      const found = await takeClip(narrow ? 'panel' : 'tab', windowId);
      if (!found) return;
      onArrival.current();
      setClip(found);
    };
    const start = () => { look().catch(() => { /* the user can pick it again */ }); };
    start();
    document.addEventListener('visibilitychange', start);
    const stop = onClip(start);
    return () => { document.removeEventListener('visibilitychange', start); stop(); };
  }, [narrow]);

  return { clip, done: useCallback(() => setClip(null), []) };
}
