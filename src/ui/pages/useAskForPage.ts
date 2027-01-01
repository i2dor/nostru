import { useEffect, useRef } from 'react';
import { onAskForPage, takeAskForPage } from '../../core/clip/goPage';

// Someone chose "Comment on this page" in a menu of Chrome. Only the side panel has a page next to it.
export function useAskForPage(inPanel: boolean, open: () => void): void {
  const go = useRef(open);
  go.current = open;
  useEffect(() => {
    if (!inPanel) return;
    const look = () => {
      void chrome.windows.getCurrent().then(w => takeAskForPage(w.id)).then(asked => { if (asked) go.current(); }).catch(() => { /* the window is closing */ });
    };
    look();
    return onAskForPage(look);
  }, [inPanel]);
}
