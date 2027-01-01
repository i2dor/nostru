import { useEffect, useState } from 'react';
import { readChosen, type Chosen } from '../../core/pages/chosen';

const LOOK_MS = 700;

// What the user has marked on the open page, as long as this is on the screen. It stays here until they post it.
export function useChosen(tabId: number | undefined, address: string | undefined): Chosen | null {
  const [chosen, setChosen] = useState<Chosen | null>(null);
  useEffect(() => {
    setChosen(null);
    if (tabId === undefined || !address) return;
    let gone = false;
    let timer: ReturnType<typeof setTimeout>;
    const look = async () => {
      if (!document.hidden) {
        const found = await readChosen(tabId);
        if (gone) return;
        setChosen(before => (before?.text === found?.text && before?.context === found?.context ? before : found));
      }
      timer = setTimeout(() => void look(), LOOK_MS);
    };
    void look();
    return () => { gone = true; clearTimeout(timer); };
  }, [tabId, address]);
  return chosen;
}
