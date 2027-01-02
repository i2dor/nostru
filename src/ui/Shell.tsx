import {
  IconArticle, IconArrowAutofitWidth, IconLayoutSidebarRight, IconArrowLeft, IconChevronDown, IconDeviceMobile, IconExternalLink, IconEye, IconEyeOff, IconFileSearch,
  IconHeart, IconHelpCircle, IconLogout, IconMessages, IconSettings, IconTrash, IconUserCircle, IconUserPlus, IconUsers, IconWorld,
} from '@tabler/icons-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { NDKEvent } from '@nostr-dev-kit/ndk';
import { isFindShortcut } from '../core/find/findText';
import { FindBar } from './components/FindBar';
import { pauseHidden, pauseOthers } from '../core/media/playback';
import { AccountProvider, useAccount, useNpub, usePrivkey, useRemoteSession } from './context/AccountContext';
import { useConfiguredRelays, useOwnLists, useProfile, useUnread } from './feed/hooks';
import { clearUnread, countText } from '../core/store/unread';
import { saveAccountName, normalizeAccountName } from '../core/store';
import { NDKProvider } from '../core/ndk';
import { ColumnNav, NavProvider, useNav, useWay, type Pushed } from './context/NavContext';
import { columns, fitsBeside, fitsTwo, SIDES_REM } from './context/way';
import { ColumnHead } from './components/ColumnHead';
import { DraftContext, QuoteContext, WriteContext } from './context/QuoteContext';
import { OnboardingScreen } from './screens/OnboardingScreen';
import { UnlockScreen } from './screens/UnlockScreen';
import { ThreadView } from './screens/ThreadView';
import { ProfileView, FollowListView, FollowersView } from './screens/ProfileView';
import { PermissionsScreen } from './screens/PermissionsScreen';
import { WalletScreen } from './screens/WalletScreen';
import { MessagesScreen } from './screens/MessagesScreen';
import { ConversationView } from './screens/ConversationView';
import { WriteToScreen } from './screens/WriteToScreen';
import { roomId } from '../core/dm/rooms';
import { PagesScreen } from './pages/PagesScreen';
import { NotificationsScreen } from './screens/NotificationsScreen';
import { SearchScreen } from './screens/SearchScreen';
import { BookmarksScreen } from './screens/BookmarksScreen';
import { PeopleListScreen } from './screens/PeopleListScreen';
import { PAGE_NAMES, SettingsScreen } from './screens/SettingsScreen';
import { FollowSuggestions } from './screens/FollowSuggestions';
import { HelpScreen } from './screens/HelpScreen';
import { EventRefView } from './screens/EventRefView';
import { ArticleEditor } from './articles/ArticleEditor';
import { ArticleView } from './screens/ArticleView';
import { WalletProvider } from './context/WalletContext';
import { ListActionProvider } from './context/ListActionContext';
import { FeedView } from './feed/FeedView';
import { GoLive } from './live/GoLive';
import { GiveBadges } from './badges/GiveBadges';
import { TellRelease, TellReleaseLine } from './update/TellRelease';
import { SupportScreen } from './support/SupportScreen';
import { PayTargetsScreen } from './wallet/PayTargetsScreen';
import { AccessBanner } from './components/AccessBanner';
import { UpdateBanner } from './update/UpdateBanner';
import { useBadgeUpdates } from './badges/hooks';
import { useStatusUpdates } from './status/hooks';
import { isMaker } from '../core/feed/maker';
import { LiveView } from './live/LiveView';
import { PhoneBubble } from './components/PhoneBubble';
import { StudioBar } from './live/StudioBar';
import { ShareDrafts } from './drafts/ShareDrafts';
import { ShareMessages } from './messages/ShareMessages';
import { useAskToGoLive, useLentAccount } from './live/hooks';
import { LuckyView } from './explore/LuckyView';
import { PackView } from './explore/PackView';
import { PopularView, ServiceFeedView } from './explore/FeedViews';
import { truncateNpub, encodePubkey } from '../core/keys';
import { followLooks, setLooks, TEXT_SIZES, type Menu } from '../core/store/theme';
import { useLooks } from './components/LooksSettings';
import { getTwoColumns, getWideLayout, setTwoColumns, setWideLayout } from '../core/store/settings';
import { isNewAccount, clearNewAccount } from '../core/store/newAccount';
import { RelayListBox } from './components/RelayListBox';
import { openInTab, openPanel } from '../core/openPages';
import { useClip } from './clip/useClip';
import { Composer, type WritingState } from './components/Composer';
import { WriteButton } from './components/WriteButton';
import { MoreMenu, NewDot, PLACE_LOOKS, type MoreAction } from './components/MoreMenu';
import { ViewCards } from './components/ViewCards';
import { GoContext, useView, type SettingsPage, type Target } from './context/GoContext';
import { atLeast, countDay, isNews, keepInMenu, LEVEL_NAMES, menuOf, opened, today, type Place } from '../core/store/level';
import { LivesScreen } from './live/Lives';
import { DraftsScreen } from './drafts/DraftsScreen';
import type { Draft } from '../core/store/drafts';
import { useAskForPage } from './pages/useAskForPage';
import { useAskForNotes, useDueReminders } from './messages/reminders';
import { endLive, useStudio } from './live/studio';
import { Guard } from './components/Guard';
import { PayWatch } from './wallet/PayWatch';
import { PageBar } from './pages/PageBar';
import { PageView } from './pages/PageView';

type MainView = 'app' | 'permissions' | 'settings' | 'wallet' | 'addAccount' | 'help' | 'suggestions' | 'blocked' | 'muted';

export function AccountSwitcher({ onNavigate, menu, narrow }: { onNavigate: (view: MainView) => void; menu: Menu; narrow: boolean }) {
  const { session, switchAccount, lock, deleteAccount } = useAccount();
  const { push } = useNav();
  const [open, setOpen] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null);
  const npub = useNpub();
  const profile = useProfile(session.status === 'unlocked' ? session.account.pubkey : '');
  const close = () => { setOpen(false); setConfirmDelete(null); };
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') close(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);

  if (session.status !== 'unlocked') return null;
  const name = normalizeAccountName(profile?.displayName, profile?.name) || (npub ? truncateNpub(npub, 6) : '');

  return (
    <div className={`relative flex min-w-0 items-center gap-1.5 ${menu === 'top' ? '' : narrow ? 'flex-col' : 'w-full'}`}>
      <button
        onClick={() => { onNavigate('app'); push({ view: 'profile', pubkey: session.account.pubkey }); setOpen(false); }}
        className="flex min-w-0 flex-1 items-center gap-1.5 text-xs text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-200 transition-colors"
        aria-label="View your profile"
        title="Your profile"
      >
        <IconUserCircle size={18} className="shrink-0" />
        <span className={`max-w-[9rem] truncate ${menu !== 'top' && narrow ? 'hidden' : ''}`}>{name}</span>
      </button>
      <button
        onClick={() => setOpen(o => !o)}
        className="shrink-0 p-1 text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-300 transition-colors"
        aria-label="Account menu"
        aria-expanded={open}
        title="Accounts, log out"
      >
        <IconChevronDown size={14} />
      </button>
      {open && <div className="fixed inset-0 z-40" onClick={close} />}
      {open && (
        <div className={`absolute w-56 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 shadow-lg py-1 z-50 ${MENU_AT[menu]}`}>
          {session.allAccounts.map(account => (
            <div key={account.pubkey}>
              <div className="flex items-center group">
                <button
                  onClick={() => {
                    if (account.pubkey === session.account.pubkey) {
                      onNavigate('app');
                      push({ view: 'profile', pubkey: account.pubkey });
                      setOpen(false);
                    } else {
                      void switchAccount(account.pubkey);
                      setOpen(false);
                      setConfirmDelete(null);
                    }
                  }}
                  className={`flex-1 text-left px-3 py-2 text-xs font-mono hover:bg-zinc-50 dark:hover:bg-zinc-800 transition-colors ${
                    account.pubkey === session.account.pubkey ? 'text-accent font-medium' : 'text-zinc-600 dark:text-zinc-400'
                  }`}
                >
                  {truncateNpub(encodePubkey(account.pubkey))}
                  {account.remote && <span title="Its key is in a signer app on your phone"><IconDeviceMobile size={13} className="ml-1.5 inline align-[-2px]" aria-label="Its key is in a signer app on your phone" /></span>}
                </button>
                {confirmDelete !== account.pubkey && (
                  <button
                    onClick={e => { e.stopPropagation(); setConfirmDelete(account.pubkey); }}
                    className="pr-3 text-zinc-300 dark:text-zinc-600 hover:text-red-400 opacity-0 group-hover:opacity-100 focus:opacity-100 transition-opacity"
                    aria-label="Remove account"
                  >
                    <IconTrash size={12} />
                  </button>
                )}
              </div>
              {confirmDelete === account.pubkey && (
                <div className="mx-2 mb-1 space-y-2 rounded-lg bg-red-50 p-2.5 text-xs leading-relaxed text-zinc-700 dark:bg-red-950/40 dark:text-zinc-200">
                  <p className="font-medium">Remove this account?</p>
                  <p>
                    {account.remote
                      ? 'Its key stays in your signer app. The drafts and the copy of your notes that are here are deleted.'
                      : 'Nostru deletes its secret key from this browser, with your drafts and the copy of your notes. Without your nsec, saved somewhere else, nobody can bring the account back, nor open its payment keys.'}
                  </p>
                  <div className="flex gap-3">
                    <button onClick={() => { void deleteAccount(account.pubkey); setConfirmDelete(null); setOpen(false); }} className="font-medium text-red-500 hover:text-red-600">{account.remote ? 'Remove' : 'I have my nsec, remove'}</button>
                    <button onClick={() => setConfirmDelete(null)} className="text-zinc-500 hover:underline">Keep</button>
                  </div>
                </div>
              )}
            </div>
          ))}
          <div className="border-t border-zinc-100 dark:border-zinc-800 mt-1 pt-1">
            <button
              onClick={() => { onNavigate('addAccount'); setOpen(false); }}
              className="w-full text-left px-3 py-2 text-xs text-zinc-500 hover:bg-zinc-50 dark:hover:bg-zinc-800 flex items-center gap-2 transition-colors"
            >
              <IconUserPlus size={12} /> Add account
            </button>
            <button
              onClick={() => { lock(); setOpen(false); }}
              className="w-full text-left px-3 py-2 text-xs text-zinc-500 hover:bg-zinc-50 dark:hover:bg-zinc-800 flex items-center gap-2 transition-colors"
            >
              <IconLogout size={12} /> Log out
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

// One thing that was opened: a thread, a profile, and so on
function Opened({ state, pubkey, narrow }: { state: Pushed; pubkey: string; narrow: boolean }) {
  return (
    state.view === 'thread' ? (
      <ThreadView event={state.event} />
    ) : state.view === 'profile' ? (
      <ProfileView pubkey={state.pubkey} />
    ) : state.view === 'follow-list' ? (
      <FollowListView pubkeys={state.pubkeys} title={state.title} />
    ) : state.view === 'followers' ? (
      <FollowersView pubkey={state.pubkey} relays={state.relays} among={state.among} total={state.total} />
    ) : state.view === 'conversation' ? (
      <ConversationView people={state.people} room={state.room} post={state.post} subject={state.subject} keep={state.keep} find={state.find} />
    ) : state.view === 'write-to' ? (
      <WriteToScreen post={state.post} addTo={state.addTo} />
    ) : state.view === 'search' ? (
      <SearchScreen initialQuery={state.query} />
    ) : state.view === 'event-ref' ? (
      <EventRefView eventId={state.eventId} author={state.author} relays={state.relays} />
    ) : state.view === 'address-ref' ? (
      <EventRefView address={state} relays={state.relays} />
    ) : state.view === 'live' ? (
      <LiveView event={state.event} />
    ) : state.view === 'go-live' ? (
      <GoLive pubkey={pubkey} narrow={narrow} />
    ) : state.view === 'give-badges' ? (
      isMaker(pubkey) ? <GiveBadges /> : null
    ) : state.view === 'tell-release' ? (
      isMaker(pubkey) ? <TellRelease /> : null
    ) : state.view === 'support' ? (
      <SupportScreen pubkey={pubkey} />
    ) : state.view === 'pay-targets' ? (
      <PayTargetsScreen pubkey={pubkey} />
    ) : state.view === 'bookmarks' ? (
      <BookmarksScreen />
    ) : state.view === 'article' ? (
      <ArticleView event={state.event} />
    ) : state.view === 'write-article' ? (
      <ArticleEditor pubkey={pubkey} draft={state.draft} event={state.event} text={state.text} unsure={state.unsure} />
    ) : state.view === 'pack' ? (
      <PackView pack={state.pack} pubkey={pubkey} />
    ) : state.view === 'service-feed' ? (
      <ServiceFeedView service={state.service} pubkey={pubkey} />
    ) : state.view === 'popular' ? (
      <PopularView pubkey={pubkey} />
    ) : state.view === 'lucky' ? (
      <LuckyView pubkey={pubkey} />
    ) : state.view === 'drafts' ? (
      <DraftsScreen />
    ) : state.view === 'page' ? (
      <PageView pubkey={pubkey} narrow={narrow} />
    ) : null
  );
}

const MENU_AT: Record<Menu, string> = { top: 'right-0 top-full mt-1', left: 'left-full bottom-0 ml-2', right: 'right-full bottom-0 mr-2' };

const NOTHING = () => {};
// Where the user already writes something, or is live, no button lies over it
const HAS_ITS_OWN_BOX: string[] = ['conversation', 'write-to', 'live', 'go-live', 'page', 'write-article', 'support', 'pay-targets'];

// How many places of the menu fit next to each other; at the side there is room for all
const ROOM = { side: 10, narrow: 7, wide: 6 };

function MainContent({ narrow, pubkey }: { narrow: boolean; pubkey: string }) {
  const { current, push, pop, home } = useNav();
  const { way, close, goTo, keep, release } = useWay();
  const [activeTab, setActiveTab] = useState<Place>('feed');
  const [visited, setVisited] = useState<Place[]>([]); // what asks the relays only once it is opened
  const [settingsPage, setSettingsPage] = useState<SettingsPage | null>(null);
  const view = useView();
  const [mainView, setMainView] = useState<MainView>('app');
  const [fromSettings, setFromSettings] = useState(false); // then Back goes there
  const [wideLayout, setWideLayoutState] = useState(false);
  const [twoWanted, setTwoWanted] = useState(false);
  const [width, setWidth] = useState(window.innerWidth);
  const prevPubkeyRef = useRef(pubkey);
  const rootRef = useRef<HTMLDivElement>(null);
  const [findKey, setFindKey] = useState(0);
  const relayUrls = useConfiguredRelays();
  const { clip, done: clipDone } = useClip(narrow, NOTHING);
  const [quoted, setQuoted] = useState<NDKEvent | null>(null);
  const quoteDone = useCallback(() => setQuoted(null), []);
  const quote = useCallback((event: NDKEvent) => setQuoted(event), []);
  const [words, setWords] = useState<string | null>(null); // for a new post
  const wordsDone = useCallback(() => setWords(null), []);
  const write = useCallback((text: string) => setWords(text), []);
  const [draft, setDraft] = useState<Draft | null>(null);
  const draftDone = useCallback(() => setDraft(null), []);
  const openDraft = useCallback((saved: Draft) => setDraft(saved), []);
  const [asked, setAsked] = useState<{ times: number; wish?: 'poll' | 'later' }>({ times: 0 }); // how often the user wanted to write
  const askToWrite = (wish?: 'poll' | 'later') => setAsked(a => ({ times: a.times + 1, wish }));
  const [writing, setWriting] = useState<WritingState>('nothing');
  const [posts, setPosts] = useState<NDKEvent[]>([]);
  const onPublished = useCallback((event: NDKEvent) => setPosts(before => [event, ...before]), []);
  const posted = useMemo(() => posts.filter(p => p.pubkey === pubkey), [posts, pubkey]);
  const looks = useLooks()?.looks;
  const menu = looks?.menu ?? 'top';
  const beside = menu !== 'top';
  const rem = TEXT_SIZES[looks?.text ?? 'normal'];
  const outside = !narrow && !beside && fitsBeside(width, rem); // the round button stands next to the columns
  const two = !narrow && twoWanted && !!looks && fitsTwo(outside ? width - SIDES_REM * rem : width, rem, beside);
  const { left, right } = columns(way, two);
  const isOverlay = mainView !== 'app';
  const alone = mainView === 'addAccount'; // what is open belongs to the other account
  const showing = [isOverlay ? null : left, right].filter(e => e !== null).sort((a, b) => a.id - b.id); // in this order React moves nothing, and a video goes on
  const onList = !isOverlay && !left; // the feed, the notifications and so on are on the screen
  const inNotes = showing.some(({ state }) => state.view === 'conversation' && roomId(state.people) === pubkey);
  const toNotes = useCallback(() => {
    setMainView('app');
    if (!inNotes) push({ view: 'conversation', people: [pubkey] });
  }, [inNotes, push, pubkey]);
  useAskForNotes(toNotes);
  const due = useDueReminders(pubkey);
  const toGoLive = useCallback(() => { setMainView('app'); push({ view: 'go-live' }); }, [push]);
  useAskToGoLive(!narrow, toGoLive);
  const onPage = showing.some(({ state }) => state.view === 'page');
  const toPage = useCallback(() => { setMainView('app'); if (!onPage) push({ view: 'page' }); }, [onPage, push]);
  useAskForPage(narrow, toPage);
  useLentAccount(pubkey);
  useBadgeUpdates();
  useStatusUpdates();

  useEffect(() => {
    getWideLayout().then(setWideLayoutState);
    getTwoColumns().then(setTwoWanted);
    const onResize = () => setWidth(window.innerWidth);
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  const { kept } = way;
  useEffect(() => { if (kept && looks && !two) release(); }, [kept, looks, two, release]); // no place for it any more

  useEffect(() => {
    if (prevPubkeyRef.current !== pubkey) {
      prevPubkeyRef.current = pubkey;
      if (mainView === 'addAccount') {
        setMainView('app');
        release();
        home();
      }
    }
  }, [pubkey, mainView, release, home]);

  const [isNew, setIsNew] = useState(false);
  useEffect(() => {
    let current = true;
    setIsNew(false);
    isNewAccount(pubkey).then(yes => {
      if (!current || !yes) return;
      setIsNew(true);
      setFromSettings(false);
      setMainView('suggestions');
    }).catch(() => { /* the empty feed offers the same screen */ });
    return () => { current = false; };
  }, [pubkey]);

  const closeOverlay = () => {
    if (mainView === 'suggestions') {
      setIsNew(false);
      void clearNewAccount(pubkey);
    }
    setMainView('app');
  };
  const openMain = (view: MainView, inSettings = false) => {
    setFromSettings(inSettings);
    setMainView(view);
  };
  const goBack = () => {
    if (!isOverlay) pop();
    else if (mainView === 'settings' && settingsPage) setSettingsPage(null);
    else if (fromSettings) openMain('settings');
    else closeOverlay();
  };

  useEffect(() => {
    if (!narrow) return; // in a tab Chrome's own find works, in the side panel it does not
    const mac = /mac/i.test(navigator.platform);
    const onKey = (e: KeyboardEvent) => {
      if (!isFindShortcut(e, mac)) return;
      e.preventDefault();
      setFindKey(k => k + 1);
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [narrow]);

  useEffect(() => {
    const onPlay = (e: Event) => pauseOthers(e.target, document.querySelectorAll<HTMLMediaElement>('video, audio'));
    document.addEventListener('play', onPlay, true); // 'play' does not bubble
    return () => document.removeEventListener('play', onPlay, true);
  }, []);

  useEffect(() => {
    pauseHidden(document.querySelectorAll<HTMLMediaElement>('video, audio'), document.pictureInPictureElement);
  }, [left, right, activeTab, mainView]);

  const handleWideLayoutChange = useCallback(async (value: boolean) => {
    setWideLayoutState(value);
    await setWideLayout(value);
  }, []);

  const handleTwoColumnsChange = useCallback(async (value: boolean) => {
    setTwoWanted(value);
    await setTwoColumns(value);
  }, []);

  const lastPlace = useRef(current);
  useEffect(() => { // from a new post one can go to a profile or a draft, also over the settings
    if (lastPlace.current === current) return;
    lastPlace.current = current;
    setMainView('app');
  }, [current]);

  const discreet = looks?.discreet ?? false;

  // What is on the screen counts as seen. A tab of Chrome behind others is not.
  useOwnLists(pubkey);
  const { notes, messages } = useUnread(pubkey);
  const [visible, setVisible] = useState(!document.hidden);
  useEffect(() => {
    const onChange = () => setVisible(!document.hidden);
    document.addEventListener('visibilitychange', onChange);
    return () => document.removeEventListener('visibilitychange', onChange);
  }, []);
  const seesNotes = visible && onList && activeTab === 'notifications';
  const seesMessages = visible && !alone && (showing.some(e => e.state.view === 'conversation') || (onList && activeTab === 'messages'));
  useEffect(() => {
    if (seesNotes && notes.length > 0) void clearUnread(pubkey, 'notes');
    if (seesMessages && messages > 0) void clearUnread(pubkey, 'messages');
  }, [pubkey, seesNotes, seesMessages, notes, messages]);
  const news: Partial<Record<Place, number>> = { notifications: notes.length, messages };
  useEffect(() => { if (visible) void countDay(today()); }, [visible]);
  const showBack = !onList;

  const headerTitles: Partial<Record<MainView, string>> = {
    permissions: 'Connected sites',
    settings: 'Settings',
    wallet: 'Wallet',
    addAccount: 'Add account',
    help: 'Help & docs',
    suggestions: 'People to follow',
    blocked: 'Blocked users',
    muted: 'Muted users',
  };

  const headerLeft = showBack ? (
    <button
      onClick={goBack}
      className="flex items-center gap-1 text-sm text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-200 transition-colors"
    >
      <IconArrowLeft size={16} />
      <span>Back</span>
    </button>
  ) : (
    <span className="text-accent font-medium text-sm">Nostru</span>
  );

  const widthCls = narrow || (wideLayout && !outside) ? 'w-full' : `mx-auto ${outside ? 'w-[calc(100%-11rem)]' : 'w-full'} ${wideLayout ? '' : right ? (beside ? 'max-w-[94rem]' : 'max-w-[84rem]') : beside ? 'max-w-[52rem]' : 'max-w-2xl'}`;

  const toPlace = (place: Place) => {
    void opened(place);
    if (place === 'notes') { toNotes(); return; }
    if (isOverlay) closeOverlay();
    home();
    setActiveTab(place);
    setVisited(before => (before.includes(place) ? before : [...before, place]));
  };
  const go = (target: Target) => {
    if (target.to === 'place') toPlace(target.place);
    else if (target.to === 'settings') { setSettingsPage(target.page ?? null); openMain('settings'); }
    else if (target.to === 'write') askToWrite(target.wish);
    else if (target.to === 'screen') openMain(target.screen, mainView === 'settings');
    else if (target.to === 'own-profile') { setMainView('app'); push({ view: 'profile', pubkey }); }
    else { setMainView('app'); push({ view: target.to }); }
  };

  const shown = menuOf(view ?? { level: 'genius', kept: [] }, beside ? ROOM.side : narrow ? ROOM.narrow : ROOM.wide);
  const isDot = (place: Place) => !!view && isNews(view, place);
  const redDot = <span className="h-2 w-2 shrink-0 rounded-full bg-red-600" />;
  const tabs = shown.menu.map(id => {
    const { icon: Icon, label } = PLACE_LOOKS[id];
    const here = id === 'notes' ? inNotes && !onList : activeTab === id && onList;
    const count = news[id] ?? 0;
    const waits = id === 'notes' && due > 0;
    const place = !beside
      ? `gap-1.5 px-3 py-2.5 text-xs border-b-2 ${here ? 'border-accent' : 'border-transparent'}`
      : narrow ? `justify-center rounded-lg py-2 ${here ? 'bg-accent/10' : ''}` : `gap-3 rounded-lg px-3 py-2 text-sm ${here ? 'bg-accent/10 font-medium' : ''}`;
    const says = count > 0 ? `${label}, ${count} new` : waits ? `${label}, ${due} due` : label;
    return (
      <button
        key={id}
        onClick={() => toPlace(id)}
        title={waits ? `Notes to yourself (reminders due: ${due})` : label}
        aria-label={says}
        aria-current={here ? 'page' : undefined}
        className={`flex shrink-0 items-center transition-colors ${place} ${here ? 'text-accent' : 'text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-300'}`}
      >
        <span className="relative">
          <Icon size={18} />
          {count > 0 && (
            <span className="absolute -top-1.5 left-2.5 min-w-[14px] px-0.5 rounded-full bg-red-600 text-white text-[9px] leading-[14px] text-center tabular-nums">
              {countText(count)}
            </span>
          )}
          {waits ? <span className="absolute -right-1 -top-1 h-2 w-2 rounded-full bg-red-600" /> : isDot(id) && <NewDot className="absolute -right-1 -top-1" />}
        </span>
        {!narrow && <span>{label}</span>}
      </button>
    );
  });

  const complete = !view || atLeast(view.level, 'standard');
  const actions: MoreAction[][] = [
    [
      ...(complete || discreet ? [{ icon: discreet ? IconEyeOff : IconEye, label: discreet ? 'Show messages and amounts' : 'Blur messages and amounts', onPick: () => void setLooks({ discreet: !discreet }) }] : []),
      ...(narrow ? [
        { icon: IconMessages, label: 'Comment on the open web page', onPick: () => go({ to: 'page' }) },
        { icon: IconFileSearch, label: 'Find on this screen', onPick: () => setFindKey(k => k + 1) },
        { icon: IconExternalLink, label: 'Open in a tab', onPick: () => void openInTab() },
      ] : [{ icon: IconLayoutSidebarRight, label: 'Open in the side panel', onPick: () => void openPanel() }, { icon: IconArrowAutofitWidth, label: wideLayout ? 'Back to a narrow column' : 'Use the full width', onPick: () => void handleWideLayoutChange(!wideLayout) }]),
    ],
    [
      ...(complete ? [{ icon: IconArticle, label: 'Write an article', onPick: () => go({ to: 'write-article' }) }] : []),
      { icon: IconUsers, label: 'People to follow', onPick: () => openMain('suggestions') },
      ...(complete ? [{ icon: IconWorld, label: 'Connected sites', onPick: () => openMain('permissions') }] : []),
      { icon: IconSettings, label: 'Settings', onPick: () => go({ to: 'settings' }) },
      { icon: IconHelpCircle, label: 'Help', onPick: () => openMain('help') },
      { icon: IconHeart, label: 'Help Nostru grow', onPick: () => go({ to: 'support' }) },
    ],
  ];
  const more = (
    <MoreMenu
      menu={menu}
      narrow={narrow}
      places={shown.more}
      signs={Object.fromEntries(shown.more.map(p => [p, p === 'notes' && due > 0 ? redDot : isDot(p) ? <NewDot /> : null]))}
      attention={shown.more.some(p => isDot(p) || (p === 'notes' && due > 0))}
      groups={actions}
      foot={{ text: `You see: ${view ? LEVEL_NAMES[view.level] : ''}. Change it`, onPick: () => go({ to: 'settings', page: 'level' }) }}
      onPlace={toPlace}
      onKeep={place => void keepInMenu(place, true)}
    />
  );
  const round = !beside && (onList || (!isOverlay && left !== null && !HAS_ITS_OWN_BOX.includes(left.state.view)));
  const corner = <WriteButton state={writing} place={outside ? 'outside' : 'corner'} onPress={() => askToWrite()} />;
  const account = <AccountSwitcher onNavigate={screen => { if (screen !== 'app') openMain(screen); else if (isOverlay) closeOverlay(); }} menu={menu} narrow={narrow} />;

  return (
    <GoContext.Provider value={go}>
    <QuoteContext.Provider value={quote}>
    <WriteContext.Provider value={write}>
    <DraftContext.Provider value={openDraft}>
    <div ref={rootRef} className={`relative flex h-full ${menu === 'right' ? 'flex-row-reverse' : ''} ${looks && view ? '' : 'invisible'} ${widthCls}`}>
      {beside && (
        <aside data-find-ignore className={`flex shrink-0 flex-col border-zinc-100 py-3 dark:border-zinc-800 ${menu === 'left' ? 'border-r' : 'border-l'} ${narrow ? 'w-12 px-1.5' : 'w-40 px-2'}`}>
          {!narrow && <span className="px-3 pb-3 text-sm font-medium text-accent">Nostru</span>}
          <nav className="flex min-h-0 flex-col gap-0.5 overflow-y-auto overflow-x-hidden">{tabs}{more}</nav>
          <WriteButton state={writing} place={narrow ? 'icon' : 'menu'} onPress={() => askToWrite()} />
          <div className={`mt-auto flex pt-3 ${narrow ? 'justify-center' : 'px-3'}`}>{account}</div>
        </aside>
      )}
      <div key="main" className="relative flex h-full min-w-0 flex-1 flex-col">
      <header data-find-ignore className={`items-center justify-between px-4 py-3 border-b border-zinc-100 dark:border-zinc-800 shrink-0 ${beside && !showBack ? 'hidden' : 'flex'}`}>
        {headerLeft}
        {isOverlay
          ? <span className="text-sm font-medium">{mainView === 'settings' && settingsPage ? PAGE_NAMES[settingsPage] : headerTitles[mainView] ?? ''}</span>
          : !beside && <div className="flex min-w-0 items-center gap-3">{more}{account}</div>
        }
      </header>
      <StudioBar on={showing.map(e => e.state)} onShow={event => { setMainView('app'); push({ view: 'live', event }); }} />
      <TellReleaseLine pubkey={pubkey} />
      <ShareDrafts key={`drafts:${pubkey}`} pubkey={pubkey} />
      <ShareMessages key={`messages:${pubkey}`} pubkey={pubkey} />
      <PayWatch key={pubkey} pubkey={pubkey} onLook={() => { setMainView('app'); push({ view: 'profile', pubkey }); }} />
      {findKey > 0 && <FindBar rootRef={rootRef} focusKey={findKey} onClose={() => setFindKey(0)} />}

      <nav data-find-ignore className={`flex border-b border-zinc-100 dark:border-zinc-800 shrink-0 ${narrow ? 'justify-around' : 'gap-1 px-2'} ${beside || !onList ? 'hidden' : ''}`}>
        {!beside && tabs}
      </nav>
      <div className="flex min-h-0 flex-1">
      {/* Overlay screens (settings / wallet / etc.) - unmount/remount is fine */}
      {isOverlay && (
        <div className="order-1 min-w-0 flex-1 basis-0 overflow-hidden">
          <Guard what="This screen" again={`${mainView} ${settingsPage}`}>
          {mainView === 'permissions' ? (
            <PermissionsScreen />
          ) : mainView === 'settings' ? (
            <SettingsScreen
              page={settingsPage}
              onPage={setSettingsPage}
              narrow={narrow}
              wideLayout={wideLayout}
              onWideLayoutChange={handleWideLayoutChange}
              twoColumns={twoWanted}
              onTwoColumnsChange={handleTwoColumnsChange}
            />
          ) : mainView === 'blocked' || mainView === 'muted' ? (
            <PeopleListScreen key={`${mainView}:${pubkey}`} pubkey={pubkey} list={mainView} onProfile={closeOverlay} />
          ) : mainView === 'help' ? (
            <HelpScreen />
          ) : mainView === 'wallet' ? (
            <WalletScreen />
          ) : mainView === 'addAccount' ? (
            <OnboardingScreen />
          ) : mainView === 'suggestions' ? (
            <FollowSuggestions key={pubkey} pubkey={pubkey} isNew={isNew} onDone={closeOverlay} />
          ) : null}
          </Guard>
        </div>
      )}

      {/* What was opened: over the list, or next to it when there is room for two columns */}
      {showing.map(entry => (
        <section key={entry.id} className={`${alone ? 'hidden' : 'flex'} min-w-0 flex-1 basis-0 flex-col ${entry === right ? 'order-2 border-l border-zinc-100 dark:border-zinc-800' : 'relative order-1'} ${entry === left && round && !outside ? 'under-corner' : ''}`}>
          {entry === right && (
            <ColumnHead entry={entry} opened={way.opened} kept={entry === kept} me={pubkey}
              onBack={pop} onGoTo={goTo} onKeep={entry === kept ? release : keep} onClose={() => { if (entry === kept) close(entry.id); else home(); }} />
          )}
          <div className="min-h-0 flex-1 overflow-hidden">
            <ColumnNav entry={entry}><Guard what="This screen"><Opened state={entry.state} pubkey={pubkey} narrow={narrow} /></Guard></ColumnNav>
          </div>
          {entry === left && round && !outside && corner}
        </section>
      ))}

      {/* Always-mounted feed - hidden while something else stands in its column.
          Keeping it mounted preserves tab selection and scroll position. */}
      <main className={`relative order-1 min-w-0 flex-1 basis-0 overflow-hidden ${onList ? '' : 'hidden'} ${round && !outside ? 'under-corner' : ''}`}>
        <ColumnNav entry={null}>
        <div className={`h-full flex flex-col ${activeTab !== 'feed' ? 'hidden' : ''}`}>
          {narrow && <PageBar pubkey={pubkey} />}
          <RelayListBox pubkey={pubkey} />
          {view && <ViewCards view={view} />}
          <div className="flex-1 min-h-0">
            {/* With other relays the feed starts again, or it would go on asking those it opened with */}
            {relayUrls && <Guard what="The feed"><FeedView key={relayUrls.join(' ')} pubkey={pubkey} level={view?.level ?? 'genius'} onFindPeople={() => openMain('suggestions')} posted={posted} /></Guard>}
          </div>
        </div>
        <div className={`h-full ${activeTab !== 'notifications' ? 'hidden' : ''}`}><Guard what="This screen"><NotificationsScreen seen={seesNotes} /></Guard></div>
        <div className={`h-full ${activeTab !== 'messages' ? 'hidden' : ''}`}><Guard what="This screen"><MessagesScreen /></Guard></div>
        {visited.includes('saved') && <div className={`h-full ${activeTab !== 'saved' ? 'hidden' : ''}`}><Guard what="This screen"><BookmarksScreen /></Guard></div>}
        {visited.includes('wallet') && <div className={`h-full ${activeTab !== 'wallet' ? 'hidden' : ''}`}><Guard what="This screen"><WalletScreen /></Guard></div>}
        {visited.includes('search') && <div className={`h-full ${activeTab !== 'search' ? 'hidden' : ''}`}><Guard what="This screen"><SearchScreen /></Guard></div>}
        {visited.includes('pages') && <div className={`h-full ${activeTab !== 'pages' ? 'hidden' : ''}`}><Guard what="This screen"><PagesScreen pubkey={pubkey} narrow={narrow} /></Guard></div>}
        {visited.includes('live') && <div className={`h-full ${activeTab !== 'live' ? 'hidden' : ''}`}><Guard what="This screen"><LivesScreen pubkey={pubkey} /></Guard></div>}
        {activeTab === 'drafts' && <Guard what="This screen"><DraftsScreen /></Guard>}
        </ColumnNav>
        {onList && round && !outside && corner}
      </main>
      </div>
      </div>
      {round && outside && corner}
      <Composer asked={asked.times} wish={asked.wish} more={!view || atLeast(view.level, 'standard')} onState={setWriting} onPublished={onPublished} quoted={quoted} onQuoteDone={quoteDone} words={words} onWordsDone={wordsDone}
        draft={draft} onDraftDone={draftDone} clip={clip} onClipDone={clipDone} />
    </div>
    </DraftContext.Provider>
    </WriteContext.Provider>
    </QuoteContext.Provider>
    </GoContext.Provider>
  );
}

// Syncs the NDK relay profile's displayName into the separate names store (once per change).
function ActiveProfileSync({ pubkey }: { pubkey: string }) {
  const profile = useProfile(pubkey);
  const name = normalizeAccountName(profile?.displayName, profile?.name);
  useEffect(() => {
    if (name) void saveAccountName(pubkey, name);
  }, [pubkey, name]);
  return null;
}

function MainView({ narrow }: { narrow: boolean }) {
  const { session } = useAccount();
  if (session.status !== 'unlocked') return null;

  return (
    <NavProvider>
      <ListActionProvider>
        <ActiveProfileSync pubkey={session.account.pubkey} />
        <MainContent narrow={narrow} pubkey={session.account.pubkey} />
      </ListActionProvider>
    </NavProvider>
  );
}

function NDKBridge({ children, narrow }: { children?: never; narrow: boolean }) {
  const privkey = usePrivkey();
  const remote = useRemoteSession();
  return (
    <NDKProvider privkey={privkey} remote={remote}>
      <WalletProvider>
        <Router narrow={narrow} />
      </WalletProvider>
    </NDKProvider>
  );
}

function Router({ narrow }: { narrow: boolean }) {
  const { session } = useAccount();

  if (session.status === 'unlocked') return <MainView narrow={narrow} />;
  // A live goes on while Nostru is locked, and can be ended there
  return (
    <div className="flex h-full flex-col">
      <StudioBar />
      <div className="min-h-0 flex-1">
        {session.status === 'loading' ? (
          <div className="flex h-full items-center justify-center">
            <div className="w-5 h-5 rounded-full border-2 border-accent border-t-transparent animate-spin" />
          </div>
        ) : session.status === 'onboarding' ? <OnboardingScreen /> : <UnlockScreen />}
      </div>
    </div>
  );
}

// The last net: Nostru itself could not be drawn. A live of the user goes on meanwhile, so it can be ended here too.
function Broken({ onAgain }: { onAgain: () => void }) {
  const { onAir } = useStudio();
  return (
    <div role="alert" className="flex h-full flex-col items-center justify-center gap-3 px-6 text-center text-sm">
      <p>Something that Nostru received cannot be shown. Your keys and your lists are safe.</p>
      {onAir && !onAir.ending && (
        <>
          <p className="text-xs text-zinc-500">Your live is still on, with your camera and your microphone as you left them.</p>
          <button type="button" onClick={() => void endLive()} className="rounded-lg bg-red-600 px-3 py-1.5 text-xs text-white">End the live</button>
        </>
      )}
      <div className="flex gap-3">
        <button type="button" onClick={onAgain} className="rounded-lg bg-accent px-3 py-1.5 text-xs text-white hover:bg-accent/90">Try again</button>
        <button type="button" onClick={() => location.reload()} className="text-xs text-accent hover:underline">Load Nostru again</button>
      </div>
    </div>
  );
}

export function Shell({ narrow = false }: { narrow?: boolean }) {
  useEffect(() => followLooks(), []);

  return (
    <AccountProvider>
      <div className="flex flex-col h-screen bg-white dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100">
        <UpdateBanner />
        <AccessBanner />
        <div className="min-h-0 flex-1"><Guard instead={tryAgain => <Broken onAgain={tryAgain} />}><NDKBridge narrow={narrow} /></Guard></div>
        <PhoneBubble />
      </div>
    </AccountProvider>
  );
}
