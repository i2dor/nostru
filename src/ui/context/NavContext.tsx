import { createContext, useCallback, useContext, useState, type ReactNode } from 'react';
import type { NDKEvent } from '@nostr-dev-kit/ndk';
import type { FeedService, Pack } from '../../core/feed/explore';
import type { SentFile } from '../../core/dm/types';

// What someone wants to keep in the notes to oneself, before it goes there
export interface ToKeep {
  content: string;
  file?: SentFile;
  add?: File[];         // pictures that are only on this computer so far
  onKept?: () => void;  // once it is in the notes
}

type ThreadNav = { view: 'thread'; event: NDKEvent };
type ProfileNav = { view: 'profile'; pubkey: string };
type ConversationNav = { view: 'conversation'; people: string[]; post?: NDKEvent; subject?: string; keep?: ToKeep }; // a post to send there; the name of a new group; for a note
type WriteToNav = { view: 'write-to'; post?: NDKEvent };
type SearchNav = { view: 'search'; query: string };
type EventRefNav = { view: 'event-ref'; eventId: string };
type AddressRefNav = { view: 'address-ref'; kind: number; pubkey: string; identifier: string };
type LiveNav = { view: 'live'; event: NDKEvent };
type GoLiveNav = { view: 'go-live' };
type GiveBadgesNav = { view: 'give-badges' };
type TellReleaseNav = { view: 'tell-release' };
type BookmarksNav = { view: 'bookmarks' };
type FollowListNav = { view: 'follow-list'; pubkeys: string[]; title: string };
type FollowersNav = { view: 'followers'; pubkey: string; relays: string[]; total: number | null; among?: string[] };
type ArticleNav = { view: 'article'; event: NDKEvent };
type PackNav = { view: 'pack'; pack: Pack };
type ServiceFeedNav = { view: 'service-feed'; service: FeedService };
type PopularNav = { view: 'popular' };
type LuckyNav = { view: 'lucky' };
type DraftsNav = { view: 'drafts' };
type PageNav = { view: 'page' }; // the web page next to the side panel
type Pushed = ThreadNav | ProfileNav | ConversationNav | WriteToNav | SearchNav | EventRefNav | BookmarksNav | FollowListNav | FollowersNav | ArticleNav | PackNav | ServiceFeedNav | PopularNav | PageNav | DraftsNav | LuckyNav | AddressRefNav | LiveNav | GoLiveNav | GiveBadgesNav | TellReleaseNav;
type NavState = { view: 'feed' } | Pushed;

interface NavContextValue {
  current: NavState;
  push: (state: Pushed) => void;
  pop: () => void;
  home: () => void; // back to the feed at once
  canPop: boolean;
}

const NavContext = createContext<NavContextValue | null>(null);

export function NavProvider({ children }: { children: ReactNode }) {
  const [stack, setStack] = useState<NavState[]>([{ view: 'feed' }]);

  const push = useCallback((state: Pushed) => {
    setStack(prev => [...prev, state]);
  }, []);

  const pop = useCallback(() => {
    setStack(prev => prev.length > 1 ? prev.slice(0, -1) : prev);
  }, []);

  const home = useCallback(() => setStack([{ view: 'feed' }]), []);

  const current = stack[stack.length - 1];
  const canPop = stack.length > 1;

  return (
    <NavContext.Provider value={{ current, push, pop, home, canPop }}>
      {children}
    </NavContext.Provider>
  );
}

export function useNav(): NavContextValue {
  const ctx = useContext(NavContext);
  if (!ctx) throw new Error('useNav must be used within NavProvider');
  return ctx;
}
