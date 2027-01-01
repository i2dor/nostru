import { useMemo, useState } from 'react';
import type { NDKEvent } from '@nostr-dev-kit/ndk';
import { IconCheck, IconNotes, IconSearch, IconUsers, IconX } from '@tabler/icons-react';
import { useAccount } from '../context/AccountContext';
import { useNav } from '../context/NavContext';
import { useBlocks, useCollect, useConfiguredRelays, useFollows, useProfile } from '../feed/hooks';
import { useConversations } from '../messages/hooks';
import { useNames } from '../messages/names';
import { useDmPeople } from '../messages/people';
import { GroupInvite } from '../messages/GroupInvite';
import { useAddToGroup } from '../messages/groups';
import { encodePubkey, truncateNpub } from '../../core/keys';
import { MAX_SUBJECT } from '../../core/dm/nip17';
import { readGroupLink } from '../../core/dm/groups';
import { MAX_GROUP, roomWith, withoutBlocked } from '../../core/dm/rooms';
import type { Conversation } from '../../core/dm/types';
import { namesOf, peopleCalled } from '../../core/people/names';
import { whatIs } from '../../core/search/people';
import { usePeopleSearch } from '../search/usePeopleSearch';

const AUTHORS_AT_ONCE = 500; // many relays drop a longer request
const SHOWN = 50; // each row asks for a profile
const rowClass = 'w-full flex items-center gap-3 px-4 py-2.5 border-b border-zinc-100 dark:border-zinc-800 hover:bg-zinc-50 dark:hover:bg-zinc-900 transition-colors text-left';
const roundClass = 'w-8 h-8 rounded-full bg-zinc-200 dark:bg-zinc-700 text-zinc-500 dark:text-zinc-300 flex items-center justify-center shrink-0';

function Person({ pubkey, picked, onPick }: { pubkey: string; picked?: boolean; onPick: () => void }) {
  const profile = useProfile(pubkey);
  const npub = truncateNpub(encodePubkey(pubkey));
  return (
    <button type="button" onClick={onPick} aria-pressed={picked} className={rowClass}>
      {profile?.image
        ? <img src={profile.image} alt="" className="w-8 h-8 rounded-full object-cover shrink-0" />
        : <span className={roundClass} />}
      <span className="flex-1 min-w-0">
        <span className="block text-sm font-medium truncate">{profile?.displayName ?? profile?.name ?? npub}</span>
        <span className="block text-xs text-zinc-400 truncate">{profile?.nip05 ?? npub}</span>
      </span>
      {picked && <IconCheck size={16} className="text-accent shrink-0" />}
    </button>
  );
}

function Group({ room, onPick }: { room: Conversation; onPick: () => void }) {
  const nameOf = useNames(room.people);
  const names = room.people.map(nameOf).join(', ');
  return (
    <button type="button" onClick={onPick} className={rowClass}>
      <span className={roundClass}><IconUsers size={16} /></span>
      <span className="flex-1 min-w-0">
        <span className="block text-sm font-medium truncate">{room.subject || names}</span>
        <span className="block text-xs text-zinc-400 truncate">{room.subject ? names : `${room.people.length + 1} people`}</span>
      </span>
    </button>
  );
}

function Picked({ people, onDrop }: { people: string[]; onDrop: (pubkey: string) => void }) {
  const nameOf = useNames(people);
  return (
    <div className="flex flex-wrap gap-1">
      {people.map(p => (
        <button key={p} type="button" onClick={() => onDrop(p)} title="Take out" className="flex items-center gap-1 max-w-full px-2 py-0.5 rounded-full bg-accent/10 text-xs text-accent dark:text-accent-light">
          <span className="truncate">{nameOf(p)}</span><IconX size={11} className="shrink-0" />
        </button>
      ))}
    </div>
  );
}

// Whom to write to: the people of the conversations first, then those the user follows, then anyone on Nostr.
// With a post one click is enough; without it one can pick several, and they make a group.
// With addTo the people that one picks join that group.
export function WriteToScreen({ post, addTo }: { post?: NDKEvent; addTo?: Conversation }) {
  const { push, pop } = useNav();
  const { session } = useAccount();
  const me = session.status === 'unlocked' ? session.account.pubkey : '';
  const all = useConversations();
  const { list: follows, uncertain, retry } = useFollows(me || null);
  const blocks = useBlocks();
  const { isHidden, isStranger } = useDmPeople(all);
  const relays = useConfiguredRelays();
  const [text, setText] = useState('');
  const [asked, setAsked] = useState(''); // the name that the search relays were asked for
  const [picked, setPicked] = useState<string[]>([]);
  const [subject, setSubject] = useState('');

  const rooms = useMemo(() => withoutBlocked(all, blocks), [all, blocks]);
  const known = useMemo(
    () => [...new Set([...rooms.filter(r => r.people.length === 1).map(r => r.id), ...(follows ?? [])])].filter(p => p !== me && !blocks.has(p) && !addTo?.people.includes(p)),
    [rooms, follows, me, blocks, addTo],
  );
  const wanted = useMemo(() => {
    if (!known.length) return null;
    const sorted = [...known].sort(); // a new message changes the order, and must not ask the relays again
    return Array.from({ length: Math.ceil(sorted.length / AUTHORS_AT_ONCE) }, (_, i) => ({ kinds: [0], authors: sorted.slice(i * AUTHORS_AT_ONCE, (i + 1) * AUTHORS_AT_ONCE) }));
  }, [known]);
  const profiles = useCollect(wanted, relays, 5000);
  const names = useMemo(() => namesOf(profiles?.events ?? []), [profiles]);

  const typed = text.trim();
  const what = whatIs(typed);
  const exact = what.is === 'code' && what.opens.action === 'open-profile' ? what.opens.pubkey : null;
  const near = exact ? [] : peopleCalled(typed, known, names);
  const link = addTo || post ? null : readGroupLink(typed);
  const groups = typed || addTo ? [] : rooms.filter(r => r.people.length > 1 && !isHidden(r.ids) && !isStranger(r));

  // The servers learn a name only when the user asks for it
  const searching = !!asked && asked === typed && !exact;
  const search = usePeopleSearch(searching || exact ? typed : '', me, follows);
  const others = searching ? search.people.filter(p => p !== me && !near.includes(p)) : [];

  // The way back from the conversation leads to where one came from, not to this list
  const open = (people: string[], name?: string) => {
    const room = people.length > 1 ? roomWith(all, people) : undefined;
    pop();
    push({ view: 'conversation', people, room: room && { id: room.id, group: room.group }, post, subject: name });
  };
  const most = MAX_GROUP - (addTo?.people.length ?? 0);
  const add = useAddToGroup();
  const pickedName = useNames(picked);
  const [adding, setAdding] = useState(false);
  const [error, setError] = useState('');
  const addThem = async () => {
    setAdding(true);
    setError('');
    try {
      // The newest state of the group, since somebody else may have added people meanwhile
      await add(all.find(r => r.ids.includes(addTo!.id)) ?? addTo!, picked, pickedName);
      pop();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'It did not work. Try again.');
      setAdding(false);
    }
  };
  const pick = (pubkey: string) => {
    if (post) { open([pubkey]); return; }
    setPicked(before => (before.includes(pubkey) ? before.filter(p => p !== pubkey) : [...before, pubkey]));
    if (typed) { setText(''); setAsked(''); }
  };
  const row = (pubkey: string) => <Person key={pubkey} pubkey={pubkey} picked={post ? undefined : picked.includes(pubkey)} onPick={() => pick(pubkey)} />;

  return (
    <div className="flex flex-col h-full">
      <div className="px-4 py-3 border-b border-zinc-100 dark:border-zinc-800 shrink-0 space-y-2">
        <p className="text-sm font-medium">{post ? 'Send this post to' : addTo ? 'Add people to the group' : 'New message'}</p>
        {picked.length > 0 && <Picked people={picked} onDrop={pick} />}
        <form onSubmit={e => { e.preventDefault(); if (typed && !exact && what.is !== 'secret') setAsked(typed); }}
          className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-zinc-100 dark:bg-zinc-800">
          <IconSearch size={15} className="text-zinc-400 shrink-0" />
          <input autoFocus type="text" value={text} onChange={e => setText(e.target.value)} placeholder="Name or npub..." aria-label="Name or npub"
            className="flex-1 min-w-0 text-sm bg-transparent focus:outline-none placeholder:text-zinc-400" />
        </form>
        <p className="text-xs text-zinc-400">
          {post ? 'You see the message before it goes. It is private, but the post itself stays public.'
            : addTo ? 'They see who is in the group, and only what is written from now on.'
            : `Pick one person, or up to ${MAX_GROUP} for a group. To join a group, paste its link here.`}
        </p>
      </div>
      <div className="flex-1 overflow-y-auto">
        {link && <div className="p-4"><GroupInvite key={link.token} link={link} /></div>}
        {!typed && picked.length === 0 && me && !addTo && (
          <button type="button" onClick={() => open([me])} className={rowClass}>
            <span className={roundClass}><IconNotes size={16} /></span>
            <span className="flex-1 min-w-0">
              <span className="block text-sm font-medium">Notes to yourself</span>
              <span className="block text-xs text-zinc-400 truncate">Only you can read them</span>
            </span>
          </button>
        )}
        {picked.length === 0 && groups.map(room => <Group key={room.id} room={room} onPick={() => open(room.people)} />)}
        {exact && (exact === me ? <p className="px-4 py-3 text-xs text-zinc-400">This is your own account.</p> : row(exact))}
        {near.slice(0, SHOWN).map(row)}
        {near.length > SHOWN && <p className="px-4 py-3 text-xs text-zinc-400">Type a name to find the others.</p>}
        {!exact && !typed && uncertain && (
          <p className="px-4 py-3 text-xs text-zinc-400">
            Not enough relays answered to load the people you follow.{' '}
            <button type="button" onClick={retry} className="text-accent hover:underline">Try again</button>
          </p>
        )}
        {!exact && !typed && !uncertain && follows === null && <p className="px-4 py-3 text-xs text-zinc-400">Loading the people you follow...</p>}
        {!exact && !typed && follows !== null && known.length === 0 && <p className="px-4 py-3 text-xs text-zinc-400">Type a name, or paste an npub.</p>}
        {what.is === 'secret' && <p role="alert" className="px-4 py-3 text-xs text-red-500">This is a private key. Nostru did not send it anywhere. Clear the field.</p>}
        {!exact && !link && typed && !searching && what.is !== 'secret' && (
          <button type="button" onClick={() => setAsked(typed)} className="w-full px-4 py-3 text-left text-xs text-accent hover:underline">
            Look for "{typed}" on all of Nostr
          </button>
        )}
        {searching && others.map(row)}
        {searching && others.length === 0 && (
          <p className="px-4 py-3 text-xs text-zinc-400">
            {search.looking ? 'Looking on all of Nostr...' : search.silent ? 'The search relays did not answer.' : 'Nobody else found.'}
          </p>
        )}
      </div>
      {picked.length > 0 && (
        <form onSubmit={e => { e.preventDefault(); if (picked.length > most || adding) return; if (addTo) void addThem(); else open(picked, picked.length > 1 ? subject : undefined); }}
          className="shrink-0 flex items-center gap-2 px-4 py-3 border-t border-zinc-100 dark:border-zinc-800">
          {picked.length > most ? (
            <p role="alert" className="flex-1 text-xs text-red-500">A group takes up to {MAX_GROUP} people besides you.</p>
          ) : error ? <p role="alert" className="flex-1 text-xs text-red-500">{error}</p> : picked.length > 1 && !addTo ? (
            <input value={subject} onChange={e => setSubject(e.target.value)} maxLength={MAX_SUBJECT} placeholder="Name of the group, if you like" aria-label="Name of the group"
              className="flex-1 min-w-0 px-2 py-1.5 text-sm rounded-lg border border-zinc-200 dark:border-zinc-700 bg-transparent focus:outline-none focus:ring-1 focus:ring-accent" />
          ) : <span className="flex-1" />}
          <button type="submit" disabled={picked.length > most || adding} className="px-3 py-1.5 text-xs rounded-lg bg-accent text-white hover:bg-accent/90 disabled:opacity-40 font-medium shrink-0">
            {addTo ? (adding ? 'Adding...' : 'Add to the group') : picked.length > 1 ? 'Write to the group' : 'Write'}
          </button>
        </form>
      )}
    </div>
  );
}
