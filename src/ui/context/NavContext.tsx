import { createContext, useContext, useMemo, useState, type ReactNode } from 'react';
import type { NDKEvent } from '@nostr-dev-kit/ndk';
import type { FeedService, Pack } from '../../core/feed/explore';
import type { SentFile } from '../../core/dm/types';
import { roomId } from '../../core/dm/rooms';
import type { Conversation } from '../../core/dm/types';
import { addressOf } from '../../core/events/deletion';
import type { ArticleStart } from '../articles/ArticleEditor';
import * as steps from './way';
import { START, type Entry, type From, type Way } from './way';

// What someone wants to keep in the notes to oneself, before it goes there
export interface ToKeep {
  content: string;
  file?: SentFile;
  add?: File[];         // pictures that are only on this computer so far
  onKept?: () => void;  // once it is in the notes
}

type ThreadNav = { view: 'thread'; event: NDKEvent };
type ProfileNav = { view: 'profile'; pubkey: string };
export type RoomOf = Pick<Conversation, 'id' | 'group'>; // a group that is there already; without it only the people are known
type ConversationNav = { view: 'conversation'; people: string[]; room?: RoomOf; post?: NDKEvent; subject?: string; keep?: ToKeep; find?: string }; // a post to send there; the name of a new group; for a note; the message to show
type WriteToNav = { view: 'write-to'; post?: NDKEvent; addTo?: Conversation }; // addTo: picks people for a group that is there
type SearchNav = { view: 'search'; query: string };
type EventRefNav = { view: 'event-ref'; eventId: string; author?: string; relays?: string[] }; // relays: the ones that the link names
type AddressRefNav = { view: 'address-ref'; kind: number; pubkey: string; identifier: string; relays?: string[] };
type LiveNav = { view: 'live'; event: NDKEvent };
type GoLiveNav = { view: 'go-live' };
type GiveBadgesNav = { view: 'give-badges' };
type TellReleaseNav = { view: 'tell-release' };
type SupportNav = { view: 'support' };
type PayTargetsNav = { view: 'pay-targets' };
type BookmarksNav = { view: 'bookmarks' };
type FollowListNav = { view: 'follow-list'; pubkeys: string[]; title: string };
type FollowersNav = { view: 'followers'; pubkey: string; relays: string[]; total: number | null; among?: string[] };
type ArticleNav = { view: 'article'; event: NDKEvent };
type WriteArticleNav = { view: 'write-article' } & ArticleStart;
type PackNav = { view: 'pack'; pack: Pack };
type ServiceFeedNav = { view: 'service-feed'; service: FeedService };
type PopularNav = { view: 'popular' };
type LuckyNav = { view: 'lucky' };
type DraftsNav = { view: 'drafts' };
type PageNav = { view: 'page' }; // the web page next to the side panel
export type Pushed = ThreadNav | ProfileNav | ConversationNav | WriteToNav | SearchNav | EventRefNav | BookmarksNav | FollowListNav | FollowersNav | ArticleNav | WriteArticleNav | PackNav | ServiceFeedNav | PopularNav | PageNav | DraftsNav | LuckyNav | AddressRefNav | LiveNav | GoLiveNav | GiveBadgesNav | TellReleaseNav | SupportNav | PayTargetsNav;
export type NavState = { view: 'feed' } | Pushed;

interface NavContextValue {
  current: NavState;
  push: (state: Pushed) => void;
  pop: () => void;
  home: () => void; // back to the feed at once
  canPop: boolean;
}

// Only for the frame around the columns
interface WayContextValue {
  way: Way<Pushed>;
  open: (state: Pushed, from: From) => void;
  close: (id: number) => void;
  goTo: (id: number) => void;
  keep: () => void;
  release: () => void;
}

const NavContext = createContext<NavContextValue | null>(null);
const WayContext = createContext<WayContextValue | null>(null);
const FEED: NavState = { view: 'feed' };

// What brings something along, like a post to send, is never the same as before
export function sameState(a: Pushed, b: Pushed): boolean {
  if (a.view === 'thread' && b.view === 'thread') return a.event.id === b.event.id;
  if (a.view === 'profile' && b.view === 'profile') return a.pubkey === b.pubkey;
  if (a.view === 'live' && b.view === 'live') return addressOf(a.event) === addressOf(b.event);
  if (a.view === 'event-ref' && b.view === 'event-ref') return a.eventId === b.eventId;
  if (a.view === 'article' && b.view === 'article') return a.event.id === b.event.id;
  // A new one, asked for twice. One that brings something along is another one.
  if (a.view === 'write-article' && b.view === 'write-article') return b.draft ? a.draft?.id === b.draft.id : !b.event && !b.text && !a.event && !a.draft;
  if (a.view === 'conversation' && b.view === 'conversation') {
    return !b.post && !b.keep && !b.find && b.subject === undefined && (a.room?.id ?? roomId(a.people)) === (b.room?.id ?? roomId(b.people));
  }
  return false;
}

export function NavProvider({ children }: { children: ReactNode }) {
  const [way, setWay] = useState<Way<Pushed>>(START);

  const actions = useMemo(() => ({
    open: (state: Pushed, from: From) => setWay(w => steps.open(w, state, from, sameState)),
    close: (id: number) => setWay(w => steps.close(w, id)),
    goTo: (id: number) => setWay(w => steps.goTo(w, id)),
    keep: () => setWay(steps.keep),
    release: () => setWay(steps.release),
    push: (state: Pushed) => setWay(w => steps.open(w, state, 'menu', sameState)),
    pop: () => setWay(steps.back),
    home: () => setWay(steps.home),
  }), []);

  const current = way.opened[way.opened.length - 1]?.state ?? FEED;
  const canPop = way.opened.length > 0;
  const { push, pop, home } = actions;

  return (
    <WayContext.Provider value={{ way, ...actions }}>
      <NavContext.Provider value={{ current, push, pop, home, canPop }}>
        {children}
      </NavContext.Provider>
    </WayContext.Provider>
  );
}

// What is opened from inside a column knows which one it comes from
export function ColumnNav({ entry, children }: { entry: Entry<Pushed> | null; children: ReactNode }) {
  const { open, close } = useWay();
  const { home, pop } = useNav();
  const id = entry?.id;
  const state = entry?.state;
  const value = useMemo(() => ({
    current: state ?? FEED,
    push: (to: Pushed) => open(to, id ?? 'list'),
    pop: id === undefined ? pop : () => close(id),
    home,
    canPop: id !== undefined,
  }), [id, state, open, close, home, pop]);
  return <NavContext.Provider value={value}>{children}</NavContext.Provider>;
}

export function useNav(): NavContextValue {
  const ctx = useContext(NavContext);
  if (!ctx) throw new Error('useNav must be used within NavProvider');
  return ctx;
}

export function useWay(): WayContextValue {
  const ctx = useContext(WayContext);
  if (!ctx) throw new Error('useWay must be used within NavProvider');
  return ctx;
}
