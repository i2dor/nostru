import { useMemo, useState } from 'react';
import type { NDKEvent } from '@nostr-dev-kit/ndk';
import { IconSearch } from '@tabler/icons-react';
import { useAccount } from '../context/AccountContext';
import { useNav } from '../context/NavContext';
import { useBlocks, useCollect, useConfiguredRelays, useFollows, useProfile } from '../feed/hooks';
import { useConversations } from '../messages/hooks';
import { encodePubkey, truncateNpub } from '../../core/keys';
import { namesOf, peopleCalled } from '../../core/people/names';
import { SEARCH_RELAYS } from '../../core/search/searchRelays';
import { authorState, searchState } from '../../core/search/searchState';

const AUTHORS_AT_ONCE = 500; // many relays drop a longer request
const SHOWN = 50; // each row asks for a profile

function Person({ pubkey, onPick }: { pubkey: string; onPick: () => void }) {
  const profile = useProfile(pubkey);
  const npub = truncateNpub(encodePubkey(pubkey));
  return (
    <button type="button" onClick={onPick}
      className="w-full flex items-center gap-3 px-4 py-2.5 border-b border-zinc-100 dark:border-zinc-800 hover:bg-zinc-50 dark:hover:bg-zinc-900 transition-colors text-left">
      {profile?.image
        ? <img src={profile.image} alt="" className="w-8 h-8 rounded-full object-cover shrink-0" />
        : <span className="w-8 h-8 rounded-full bg-zinc-200 dark:bg-zinc-700 shrink-0" />}
      <span className="flex-1 min-w-0">
        <span className="block text-sm font-medium truncate">{profile?.displayName ?? profile?.name ?? npub}</span>
        <span className="block text-xs text-zinc-400 truncate">{profile?.nip05 ?? npub}</span>
      </span>
    </button>
  );
}

// Who gets the post: the people of the conversations first, then those the user follows, then anyone on Nostr
export function SendPostScreen({ post }: { post: NDKEvent }) {
  const { push, pop } = useNav();
  const { session } = useAccount();
  const me = session.status === 'unlocked' ? session.account.pubkey : '';
  const conversations = useConversations();
  const { list: follows, uncertain, retry } = useFollows(me || null);
  const blocks = useBlocks();
  const relays = useConfiguredRelays();
  const [text, setText] = useState('');
  const [asked, setAsked] = useState(''); // the name that the search relays were asked for

  const known = useMemo(
    () => [...new Set([...conversations.map(c => c.peerPubkey), ...(follows ?? [])])].filter(p => p !== me && !blocks.has(p)),
    [conversations, follows, me, blocks],
  );
  const wanted = useMemo(() => {
    if (!known.length) return null;
    const sorted = [...known].sort(); // a new message changes the order, and must not ask the relays again
    return Array.from({ length: Math.ceil(sorted.length / AUTHORS_AT_ONCE) }, (_, i) => ({ kinds: [0], authors: sorted.slice(i * AUTHORS_AT_ONCE, (i + 1) * AUTHORS_AT_ONCE) }));
  }, [known]);
  const profiles = useCollect(wanted, relays, 5000);
  const names = useMemo(() => namesOf(profiles?.events ?? []), [profiles]);

  const typed = text.trim();
  const { pubkey: exact } = authorState(typed);
  const near = exact ? [] : peopleCalled(typed, known, names);

  const searching = !!asked && asked === typed && !exact;
  const update = useCollect(searching ? [{ kinds: [0], search: asked, limit: 30 }] : null, searching ? [...SEARCH_RELAYS] : null, 5000);
  const found = searchState(update);
  const others = searching
    ? [...new Set((update?.events ?? []).map(e => e.pubkey))].filter(p => p !== me && !near.includes(p) && !blocks.has(p))
    : [];

  // The way back from the conversation leads to the post, not to this list
  const pick = (peerPubkey: string) => { pop(); push({ view: 'conversation', peerPubkey, post }); };

  return (
    <div className="flex flex-col h-full">
      <div className="px-4 py-3 border-b border-zinc-100 dark:border-zinc-800 shrink-0 space-y-2">
        <p className="text-sm font-medium">Send this post to</p>
        <form onSubmit={e => { e.preventDefault(); if (typed && !exact) setAsked(typed); }}
          className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-zinc-100 dark:bg-zinc-800">
          <IconSearch size={15} className="text-zinc-400 shrink-0" />
          <input autoFocus type="text" value={text} onChange={e => setText(e.target.value)} placeholder="Name or npub..." aria-label="Name or npub"
            className="flex-1 min-w-0 text-sm bg-transparent focus:outline-none placeholder:text-zinc-400" />
        </form>
        <p className="text-xs text-zinc-400">You see the message before it goes. It is private, but the post itself stays public.</p>
      </div>
      <div className="flex-1 overflow-y-auto">
        {exact && (exact === me
          ? <p className="px-4 py-3 text-xs text-zinc-400">This is your own account.</p>
          : <Person key={exact} pubkey={exact} onPick={() => pick(exact)} />)}
        {near.slice(0, SHOWN).map(p => <Person key={p} pubkey={p} onPick={() => pick(p)} />)}
        {near.length > SHOWN && <p className="px-4 py-3 text-xs text-zinc-400">Type a name to find the others.</p>}
        {!exact && !typed && uncertain && (
          <p className="px-4 py-3 text-xs text-zinc-400">
            Not enough relays answered to load the people you follow.{' '}
            <button type="button" onClick={retry} className="text-accent hover:underline">Try again</button>
          </p>
        )}
        {!exact && !typed && !uncertain && follows === null && <p className="px-4 py-3 text-xs text-zinc-400">Loading the people you follow...</p>}
        {!exact && !typed && follows !== null && known.length === 0 && <p className="px-4 py-3 text-xs text-zinc-400">Type a name, or paste an npub.</p>}
        {!exact && typed && !searching && (
          <button type="button" onClick={() => setAsked(typed)} className="w-full px-4 py-3 text-left text-xs text-accent hover:underline">
            Look for "{typed}" on all of Nostr
          </button>
        )}
        {searching && others.map(p => <Person key={p} pubkey={p} onPick={() => pick(p)} />)}
        {searching && others.length === 0 && (
          <p className="px-4 py-3 text-xs text-zinc-400">
            {found === 'loading' ? 'Looking on all of Nostr...' : found === 'no-answer' ? 'The search relays did not answer.' : 'Nobody else found.'}
          </p>
        )}
      </div>
    </div>
  );
}
