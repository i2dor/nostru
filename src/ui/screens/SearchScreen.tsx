import { useState, useCallback, useMemo } from 'react';
import { IconSearch, IconX, IconAdjustments, IconUser, IconArticle, IconNote, IconPhoto, IconRefresh, IconPin, IconArrowUpRight } from '@tabler/icons-react';
import type { NDKFilter } from '@nostr-dev-kit/ndk';
import { useBlocks, useCollect, useConfiguredRelays, useFollows, useMutes, useWot } from '../feed/hooks';
import { useAccount } from '../context/AccountContext';
import { NoteCard } from '../components/NoteCard';
import { PostList } from '../components/parts';
import { ArticleCard } from '../components/ArticleCard';
import { useNav } from '../context/NavContext';
import { useGo, useView } from '../context/GoContext';
import { ExploreTab } from '../explore/ExploreTab';
import { FoundPeople, PersonRow } from '../search/FoundPeople';
import { usePeopleSearch } from '../search/usePeopleSearch';
import { findFunctions, type NostruFunction } from '../functions';
import { atLeast, isInLevel, keepInMenu, type View } from '../../core/store/level';
import { whatIs } from '../../core/search/people';
import { parseQuery } from '../../core/search/parseQuery';
import { POLL_KIND } from '../../core/events/poll';
import { MEDIA_KINDS } from '../../core/events/media';
import { COMMENT_KINDS } from '../../core/events/nip22';
import { relaysForFilter } from '../../core/search/searchRelays';
import { searchState, authorState } from '../../core/search/searchState';
import { inScope, without, type Scope } from '../../core/search/narrow';

type SearchKind = 'notes' | 'profiles' | 'articles' | 'media';

const KIND_OPTIONS: { value: SearchKind; label: string; icon: React.ElementType }[] = [
  { value: 'notes', label: 'Posts', icon: IconNote },
  { value: 'profiles', label: 'People', icon: IconUser },
  { value: 'articles', label: 'Articles', icon: IconArticle },
  { value: 'media', label: 'Pictures and videos', icon: IconPhoto },
];

function dateToUnix(dateStr: string): number | undefined {
  if (!dateStr) return undefined;
  const ms = new Date(dateStr).getTime();
  return isNaN(ms) ? undefined : Math.floor(ms / 1000);
}

const WHAT: Record<SearchKind, string> = { notes: 'posts', profiles: 'people', articles: 'articles', media: 'pictures and videos' };

const SCOPES: { value: Scope; label: string }[] = [
  { value: 'everyone', label: 'Everyone' },
  { value: 'network', label: 'Your network' },
  { value: 'follows', label: 'People you follow' },
];

export function buildFilter(query: string, kind: SearchKind = 'notes', author = '', since = '', until = '', replyingTo = ''): NDKFilter {
  const text = query.trim();
  const sinceTs = dateToUnix(since);
  const untilTs = dateToUnix(until);
  const base: NDKFilter = {};
  if (sinceTs) base.since = sinceTs;
  if (untilTs) base.until = untilTs;
  const { pubkey } = authorState(author);
  if (pubkey) base.authors = [pubkey];
  const [kinds, limit] = kind === 'profiles' ? [[0], 30] : kind === 'articles' ? [[30023], 20] : kind === 'media' ? [MEDIA_KINDS, 30] : [[1, POLL_KIND], 50];
  const f: NDKFilter = { ...base, kinds, limit };
  const { pubkey: answered } = authorState(replyingTo);
  if (answered && kind === 'notes') {
    f.kinds = [1, ...COMMENT_KINDS];
    f['#p'] = [answered];
  }
  if (kind !== 'profiles' && text.length > 1 && text.startsWith('#')) f['#t'] = [text.slice(1).toLowerCase()];
  else if (text) f.search = text;
  return f;
}

// Nostru's own functions, above what the relays have
function Functions({ found, view }: { found: NostruFunction[]; view: View | null }) {
  const go = useGo();
  if (found.length === 0) return null;
  return (
    <section aria-label="Functions of Nostru" className="border-b border-zinc-100 bg-accent/5 py-1.5 dark:border-zinc-800">
      <p className="px-4 pb-0.5 pt-1 text-[11px] font-semibold uppercase tracking-wide text-zinc-400">In Nostru</p>
      {found.map(({ label, about, target }) => {
        const place = target.to === 'place' && view && !isInLevel(target.place, view.level) && !view.kept.includes(target.place) ? target.place : null;
        return (
          <div key={label} className="flex items-center">
            <button type="button" onClick={() => go(target)} className="flex min-w-0 flex-1 items-center gap-2 px-4 py-1.5 text-left text-sm transition-colors hover:text-accent">
              <IconArrowUpRight size={15} className="shrink-0 text-accent" />
              <span className="shrink-0 font-medium">{label}</span><span className="truncate text-xs text-zinc-400">{about}</span>
            </button>
            {place && (
              <button type="button" onClick={() => void keepInMenu(place, true)} className="flex shrink-0 items-center gap-1 px-4 py-1.5 text-xs text-accent hover:underline"><IconPin size={13} /> Keep in the menu</button>
            )}
          </div>
        );
      })}
    </section>
  );
}

const MOST_FUNCTIONS = 4;

export function SearchScreen({ initialQuery = '' }: { initialQuery?: string }) {
  const { push } = useNav();
  const view = useView();
  const [input, setInput] = useState(initialQuery);
  const [query, setQuery] = useState(initialQuery);
  const [kind, setKind] = useState<SearchKind>('notes');
  const [author, setAuthor] = useState('');
  const [since, setSince] = useState('');
  const [until, setUntil] = useState('');
  const [excluded, setExcluded] = useState('');
  const [replyingTo, setReplyingTo] = useState('');
  const [scope, setScope] = useState<Scope>('everyone');
  const [showFilters, setShowFilters] = useState(false);
  const [retryKey, setRetryKey] = useState(0);

  const typed = input.trim();
  const settled = typed === query; // what stands below belongs to what is typed
  const hasFilters = author.trim() !== '' || since !== '' || until !== ''
    || excluded.trim() !== '' || replyingTo.trim() !== '' || scope !== 'everyone';
  const { pubkey: authorPubkey, invalid: badAuthor } = authorState(author);
  const { pubkey: answeredPubkey, invalid: badAnswered } = authorState(replyingTo);
  const invalid = badAuthor || badAnswered;

  const filter = useMemo(
    () => buildFilter(query, kind, author, since, until, replyingTo),
    [query, kind, author, since, until, replyingTo],
  );

  // The list of people is needed once something is typed, or for a search among them
  const { session } = useAccount();
  const me = session.status === 'unlocked' ? session.account.pubkey : '';
  const [begun, setBegun] = useState(false);
  if (typed && !begun) setBegun(true);
  const { list: follows, uncertain, retry: retryFollows } = useFollows(scope === 'everyone' && !begun ? null : me || null);
  const { entries: network } = useWot(me, follows, scope === 'network');
  const people = scope === 'follows' ? follows : network;
  const blocks = useBlocks();
  const mutes = useMutes();

  const search = usePeopleSearch(input, me, follows);
  // Names are for the search of people. With a filter on, the relays look through the profiles as through posts.
  const byName = kind === 'profiles' && !hasFilters;

  const hasSearch = query.trim().length > 0 || !!authorPubkey || (!!answeredPubkey && kind === 'notes');
  const filters = hasSearch && !invalid && !byName ? inScope(filter, scope, people) : null;
  const nobody = scope !== 'everyone' && follows?.length === 0;

  const configured = useConfiguredRelays();
  const relays = filters
    ? ('search' in filter ? relaysForFilter(filter, []) : configured && relaysForFilter(filter, configured))
    : null;

  const update = useCollect(filters, relays as string[] | null, 5000, retryKey);
  const found = searchState(update);
  const enabled = hasSearch && !invalid && !byName && settled;

  const events = useMemo(
    () => without(update?.events ?? [], excluded)
      .filter(ev => !blocks.has(ev.pubkey) && !mutes.has(ev.pubkey))
      .sort((a, b) => (b.created_at ?? 0) - (a.created_at ?? 0)),
    [update, excluded, blocks, mutes],
  );

  const state = found === 'results' && events.length === 0 ? (update?.done ? 'empty' : 'loading') : found;

  const seenPubkeys = new Set<string>();
  const uniqueProfileEvents = kind === 'profiles'
    ? events.filter(ev => { if (seenPubkeys.has(ev.pubkey)) return false; seenPubkeys.add(ev.pubkey); return true; })
    : events;

  const handleSearch = useCallback(() => {
    const trimmed = input.trim();
    if (whatIs(trimmed).is === 'secret') return; // a private key goes nowhere
    const parsed = parseQuery(trimmed);
    if (parsed) {
      if (parsed.action === 'open-profile') {
        push({ view: 'profile', pubkey: parsed.pubkey });
        return;
      }
      if (parsed.action === 'open-note') {
        push({ view: 'event-ref', eventId: parsed.id, author: parsed.author, relays: parsed.relays });
        return;
      }
      if (parsed.action === 'open-address') {
        push({ view: 'address-ref', kind: parsed.kind, pubkey: parsed.pubkey, identifier: parsed.identifier, relays: parsed.relays });
        return;
      }
    }
    setQuery(trimmed);
  }, [input, push]);

  const handleClear = useCallback(() => {
    setInput('');
    setQuery('');
  }, []);

  const handleKeyDown = useCallback((e: React.KeyboardEvent) => {
    if (e.key === 'Enter') handleSearch();
  }, [handleSearch]);

  const handleRetry = useCallback(() => {
    setRetryKey(k => k + 1);
    if (uncertain) retryFollows();
  // retryFollows is new on each render and always does the same
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [uncertain]);

  return (
    <div className="flex flex-col h-full">
      <div className="px-3 py-2 border-b border-zinc-100 dark:border-zinc-800 shrink-0 space-y-2">
        <div className="flex items-center gap-2">
          <div className="flex-1 flex items-center gap-2 px-3 py-1.5 rounded-lg bg-zinc-100 dark:bg-zinc-800">
            <IconSearch size={15} className="text-zinc-400 shrink-0" />
            <input
              type="text"
              value={input}
              onChange={e => { setInput(e.target.value); if (!e.target.value.trim()) setQuery(''); }}
              onKeyDown={handleKeyDown}
              placeholder={kind === 'profiles' ? 'Search people...' : kind === 'articles' ? 'Search articles...' : kind === 'media' ? 'Search pictures and videos...' : 'Search people, posts, #hashtags or functions...'}
              className="flex-1 text-sm bg-transparent focus:outline-none placeholder:text-zinc-400"
            />
            {input && (
              <button onClick={handleClear} className="text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-300" aria-label="Clear">
                <IconX size={14} />
              </button>
            )}
          </div>
          <button
            onClick={() => setShowFilters(f => !f)}
            className={`p-1.5 rounded-lg transition-colors ${showFilters || hasFilters ? 'bg-accent text-white' : 'text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-300'}`}
            aria-label="Filters"
          >
            <IconAdjustments size={16} />
          </button>
        </div>

        {(typed || showFilters || kind !== 'notes') && (
          <div className="flex flex-wrap gap-1">
            {KIND_OPTIONS.map(({ value, label, icon: Icon }) => (
              <button
                key={value}
                aria-pressed={kind === value}
                onClick={() => { setKind(value); if (search.what.is === 'words' || search.what.is === 'topic' || search.what.is === 'address') setQuery(typed); }}
                className={`flex items-center gap-1 px-2 py-1 rounded text-xs transition-colors ${
                  kind === value
                    ? 'bg-accent text-white'
                    : 'bg-zinc-100 dark:bg-zinc-800 text-zinc-500 hover:text-zinc-700 dark:hover:text-zinc-300'
                }`}
              >
                <Icon size={11} /> {label}
              </button>
            ))}
          </div>
        )}

        {showFilters && (
          <div className="space-y-2 pt-1">
            <div>
              <input
                type="text"
                value={author}
                onChange={e => setAuthor(e.target.value)}
                placeholder="Author pubkey or npub"
                className={`w-full px-2 py-1.5 text-xs font-mono rounded border ${badAuthor ? 'border-red-400' : 'border-zinc-200 dark:border-zinc-700'} bg-transparent focus:outline-none focus:ring-1 focus:ring-accent`}
              />
              {badAuthor && (
                <p className="text-xs text-red-500 mt-0.5">Not a valid npub or hex key</p>
              )}
            </div>

            {kind === 'notes' && (
              <div>
                <input
                  type="text"
                  value={replyingTo}
                  onChange={e => setReplyingTo(e.target.value)}
                  placeholder="Replying to: pubkey or npub"
                  className={`w-full px-2 py-1.5 text-xs font-mono rounded border ${badAnswered ? 'border-red-400' : 'border-zinc-200 dark:border-zinc-700'} bg-transparent focus:outline-none focus:ring-1 focus:ring-accent`}
                />
                {badAnswered && (
                  <p className="text-xs text-red-500 mt-0.5">Not a valid npub or hex key</p>
                )}
              </div>
            )}

            <input
              type="text"
              value={excluded}
              onChange={e => setExcluded(e.target.value)}
              placeholder="Leave out these words"
              className="w-full px-2 py-1.5 text-xs rounded border border-zinc-200 dark:border-zinc-700 bg-transparent focus:outline-none focus:ring-1 focus:ring-accent"
            />

            <div className="flex flex-wrap items-center gap-1">
              <span className="text-xs text-zinc-400 mr-1">Posted by</span>
              {SCOPES.map(({ value, label }) => (
                <button
                  key={value}
                  onClick={() => setScope(value)}
                  className={`px-2 py-1 rounded text-xs transition-colors ${
                    scope === value
                      ? 'bg-accent text-white'
                      : 'bg-zinc-100 dark:bg-zinc-800 text-zinc-500 hover:text-zinc-700 dark:hover:text-zinc-300'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            <div className="flex gap-2">
              <div className="flex-1">
                <label className="block text-xs text-zinc-400 mb-0.5">From</label>
                <input
                  type="date"
                  value={since}
                  onChange={e => setSince(e.target.value)}
                  className="w-full px-2 py-1 text-xs rounded border border-zinc-200 dark:border-zinc-700 bg-transparent focus:outline-none focus:ring-1 focus:ring-accent"
                />
              </div>
              <div className="flex-1">
                <label className="block text-xs text-zinc-400 mb-0.5">To</label>
                <input
                  type="date"
                  value={until}
                  onChange={e => setUntil(e.target.value)}
                  className="w-full px-2 py-1 text-xs rounded border border-zinc-200 dark:border-zinc-700 bg-transparent focus:outline-none focus:ring-1 focus:ring-accent"
                />
              </div>
            </div>

            {hasFilters && (
              <button
                onClick={() => { setAuthor(''); setSince(''); setUntil(''); setExcluded(''); setReplyingTo(''); setScope('everyone'); }}
                className="text-xs text-zinc-400 hover:text-red-500 transition-colors"
              >
                Clear filters
              </button>
            )}
          </div>
        )}
      </div>

      <div className="flex-1 overflow-y-auto">
        <Functions found={findFunctions(input).slice(0, MOST_FUNCTIONS)} view={view} />
        {(!hasFilters || !settled) && <FoundPeople search={search} me={me} all={byName} onAll={() => setKind('profiles')} />}
        {typed && !byName && !settled && (search.what.is === 'words' || search.what.is === 'topic' || search.what.is === 'address') && (
          <button type="button" onClick={handleSearch} className="flex w-full items-center gap-2 px-4 py-3 text-left text-sm transition-colors hover:text-accent">
            <IconSearch size={15} className="shrink-0 text-accent" />
            <span className="truncate">Search {WHAT[kind]} for <strong>{typed}</strong></span>
            <span className="shrink-0 text-xs text-zinc-400">Enter</span>
          </button>
        )}
        {!hasSearch && !typed && !invalid && (me && view ? <ExploreTab key={me} pubkey={me} all={atLeast(view.level, 'genius')} /> : (
          <div className="flex flex-col items-center justify-center h-full gap-1 text-zinc-400">
            <IconSearch size={28} strokeWidth={1.5} />
            <p className="text-sm">Search Nostr</p>
            <p className="text-xs">Try a keyword, #hashtag, or filter by author</p>
          </div>
        ))}
        {enabled && nobody && (
          <p className="py-12 text-center text-sm text-zinc-400">You are not following anyone yet.</p>
        )}
        {enabled && !nobody && !(uncertain && !filters) && state === 'loading' && (
          <div className="flex items-center justify-center py-12">
            <div className="w-5 h-5 rounded-full border-2 border-accent border-t-transparent animate-spin" />
          </div>
        )}
        {enabled && (state === 'no-answer' || (uncertain && !filters)) && (
          <div className="flex flex-col items-center justify-center gap-3 py-12 text-zinc-400">
            <p className="text-sm">{uncertain && !filters ? 'Not enough relays answered to load your follow list.' : 'Search relays did not answer'}</p>
            <button
              onClick={handleRetry}
              className="flex items-center gap-1.5 px-3 py-1.5 text-xs bg-accent text-white rounded-lg hover:bg-accent/90 transition-colors"
            >
              <IconRefresh size={13} />
              Retry
            </button>
          </div>
        )}
        {enabled && state === 'empty' && (
          <div className="flex items-center justify-center py-12 text-zinc-400 text-sm">
            No results{query ? ` for "${query}"` : ''}
          </div>
        )}
        {enabled && state === 'results' && kind === 'profiles' && uniqueProfileEvents.map(ev => (
          <PersonRow key={ev.pubkey} pubkey={ev.pubkey} />
        ))}
        {enabled && state === 'results' && kind === 'articles' && <PostList>{events.map(ev => <ArticleCard key={ev.id} event={ev} />)}</PostList>}
        {enabled && state === 'results' && (kind === 'notes' || kind === 'media') && <PostList>{events.map(ev => <NoteCard key={ev.id} event={ev} />)}</PostList>}
      </div>
    </div>
  );
}
