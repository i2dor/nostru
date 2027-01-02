import { createContext, useContext, useEffect, useState } from 'react';
import { getView, onView, type Place, type View } from '../../core/store/level';

export type SettingsPage = 'level' | 'looks' | 'account' | 'notifications' | 'feed' | 'web' | 'servers' | 'people';

// Somewhere in Nostru that a button, Search or the news can lead to
export type Target =
  | { to: 'place'; place: Place }
  | { to: 'settings'; page?: SettingsPage }
  | { to: 'write'; wish?: 'poll' | 'later' }
  | { to: 'screen'; screen: 'permissions' | 'help' | 'suggestions' | 'addAccount' | 'blocked' | 'muted' }
  | { to: 'go-live' | 'lucky' | 'popular' | 'page' | 'write-article' | 'support' | 'pay-targets' | 'own-profile' };

export const GoContext = createContext<(target: Target) => void>(() => {});
export const useGo = () => useContext(GoContext);

// How much is in sight. null until it is read. Changes of another window count too.
export function useView(): View | null {
  const [view, setView] = useState<View | null>(null);
  useEffect(() => {
    let gone = false;
    void getView().then(v => { if (!gone) setView(before => before ?? v); });
    const stop = onView(setView);
    return () => { gone = true; stop(); };
  }, []);
  return view;
}
