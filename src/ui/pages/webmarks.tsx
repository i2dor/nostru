import { useMemo, useState, useSyncExternalStore } from 'react';
import { IconExternalLink, IconMessageCircle, IconPlus } from '@tabler/icons-react';
import type { NDKEvent } from '@nostr-dev-kit/ndk';
import { useNDK } from '../../core/ndk';
import { addressOf } from '../../core/events/deletion';
import { topicsIn } from '../../core/events/longform';
import { publishDeletion, relaysHolding, signPost } from '../../core/events/publish';
import { openWithComments } from '../../core/openPages';
import { shortAddress } from '../../core/pages/address';
import { newestWebmarks, typedPage, webmarkOf, WEBMARK_KIND, type Webmark } from '../../core/pages/webmarks';
import { addDeletedNote } from '../../core/store/deletedNotes';
import { exactTime, relativeTime } from '../../core/time';
import { NoteCard } from '../components/NoteCard';
import { Box, Button, FIELD, Label, PostList, Row, Segmented } from '../components/parts';
import { useNav } from '../context/NavContext';
import { useAllPosts, useBlocks, useDeletedNotes, useFollows, useMutes } from '../feed/hooks';
import { OlderPosts, useShown } from '../feed/OlderPosts';

const KINDS = [WEBMARK_KIND];
const quiet = 'text-xs leading-relaxed text-zinc-500 dark:text-zinc-400';

// What was published here a moment ago, until the relays show it too
let fresh: NDKEvent[] = [];
const watchers = new Set<() => void>();
const watch = (tell: () => void) => { watchers.add(tell); return () => { watchers.delete(tell); }; };
function published(event: NDKEvent): void {
  fresh = [event, ...fresh].slice(0, 50);
  for (const tell of watchers) tell();
}

// The public bookmarks of these people, and how to get older ones
function useWebmarks(authors: string[] | null) {
  const all = useAllPosts(authors, KINDS);
  const just = useSyncExternalStore(watch, () => fresh);
  const gone = useDeletedNotes();
  const list = useMemo(
    () => newestWebmarks([...all.events, ...just.filter(event => authors?.includes(event.pubkey))]).filter(({ event }) => !gone.has(event.id)),
    [all.events, just, gone, authors],
  );
  return { ...all, list };
}

const useMe = (pubkey: string) => useMemo(() => [pubkey], [pubkey]);

// Writes one, or changes it. Without an address the user types it.
function WebmarkForm({ address, title = '', old, onDone }: { address?: string; title?: string; old?: { event: NDKEvent; mark: Webmark }; onDone: () => void }) {
  const { ndk } = useNDK();
  const [typed, setTyped] = useState('');
  const [name, setName] = useState(old?.mark.title ?? title);
  const [about, setAbout] = useState(old?.mark.about ?? '');
  const [topics, setTopics] = useState(old?.mark.topics.join(', ') ?? '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const page = address ?? typedPage(typed);
  const publish = async () => {
    if (!ndk || !page || busy) return;
    setBusy(true);
    setError('');
    try {
      const { post, at } = webmarkOf({ address: page, title: name, about: about.trim(), topics: topicsIn(topics) }, old?.event);
      const event = await signPost(ndk, post, at);
      await event.publish();
      published(event);
      onDone();
    } catch (e) {
      setError(e instanceof Error && /signer app|phone/.test(e.message) ? e.message : 'No relay took it. Try again in a moment.');
      setBusy(false);
    }
  };
  return (
    <div className="space-y-2">
      {!address && (
        <label className="block space-y-1 text-xs text-zinc-500">
          <span>Address of the page</span>
          <input value={typed} onChange={e => setTyped(e.target.value)} placeholder="https://..." spellCheck={false} autoComplete="off" className={FIELD} />
        </label>
      )}
      <label className="block space-y-1 text-xs text-zinc-500"><span>Title</span><input value={name} onChange={e => setName(e.target.value)} maxLength={300} className={FIELD} /></label>
      <label className="block space-y-1 text-xs text-zinc-500">
        <span>Why it is worth a look (can stay empty)</span>
        <textarea value={about} onChange={e => setAbout(e.target.value)} rows={2} maxLength={2000} className={`${FIELD} resize-y`} />
      </label>
      <label className="block space-y-1 text-xs text-zinc-500"><span>Topics, with commas between them</span><input value={topics} onChange={e => setTopics(e.target.value)} placeholder="bitcoin, recipes" className={FIELD} /></label>
      <p className={quiet}>Everyone can see it, with the address of the page{address && <> (<span className="break-all">{shortAddress(address)}</span>)</>}. For yourself alone, save the page to your notes.</p>
      {error && <p role="alert" className="text-xs text-red-500">{error}</p>}
      <div className="flex gap-2">
        <Button look="main" onClick={() => void publish()} disabled={busy || !ndk || !page}>{busy ? 'Publishing...' : old ? 'Publish the change' : 'Publish the bookmark'}</Button>
        <Button onClick={onDone} disabled={busy}>Cancel</Button>
      </div>
    </div>
  );
}

function OwnRow({ event, mark }: { event: NDKEvent; mark: Webmark }) {
  const { ndk } = useNDK();
  const { push } = useNav();
  const [mode, setMode] = useState<'' | 'change' | 'delete'>('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const remove = async () => {
    if (!ndk || busy) return;
    setBusy(true);
    setError('');
    try {
      await publishDeletion(ndk, event.id, WEBMARK_KIND, relaysHolding(ndk, event), addressOf(event));
      await addDeletedNote(event.pubkey, event.id);
    } catch {
      setError('It could not be deleted. Try again.');
      setBusy(false);
    }
  };
  if (mode === 'change') return <Row><WebmarkForm address={mark.address} old={{ event, mark }} onDone={() => setMode('')} /></Row>;
  const act = 'text-xs text-zinc-500 hover:text-accent hover:underline disabled:opacity-50 dark:text-zinc-400';
  return (
    <Row className="space-y-1">
      <button type="button" onClick={() => void openWithComments(mark.address)} title={`Open ${mark.address}`} className="block max-w-full truncate text-left text-sm font-semibold text-accent hover:underline">{mark.title || shortAddress(mark.address)}</button>
      <p className="truncate text-xs text-zinc-500 dark:text-zinc-400">{shortAddress(mark.address)} · <span title={exactTime(mark.at)}>{relativeTime(mark.at)}</span></p>
      {mark.about && <p className="line-clamp-3 whitespace-pre-line break-words text-sm">{mark.about}</p>}
      {mark.topics.length > 0 && <p className="flex flex-wrap gap-1">{mark.topics.map(topic => <Label key={topic}>{topic}</Label>)}</p>}
      {mode === 'delete' ? (
        <p className="flex flex-wrap items-center gap-3 text-xs">
          <span className="text-red-500">Delete this bookmark? Some relays and apps may keep a copy.</span>
          <button type="button" onClick={() => void remove()} disabled={busy} className="font-medium text-red-500 hover:underline disabled:opacity-50">Yes, delete</button>
          <button type="button" onClick={() => setMode('')} disabled={busy} className={act}>No</button>
        </p>
      ) : (
        <p className="flex gap-3">
          <button type="button" onClick={() => setMode('change')} className={act}>Change</button>
          <button type="button" onClick={() => setMode('delete')} className={act}>Delete</button>
          <button type="button" onClick={() => push({ view: 'thread', event })} className={`${act} inline-flex items-center gap-1`}><IconMessageCircle size={13} /> What others say</button>
        </p>
      )}
      {error && <p role="alert" className="text-xs text-red-500">{error}</p>}
    </Row>
  );
}

const matches = (mark: Webmark, text: string) => {
  const words = text.toLowerCase().split(/\s+/).filter(Boolean);
  const all = [mark.title, mark.address, mark.about, ...mark.topics].join(' ').toLowerCase();
  return words.every(word => all.includes(word));
};

function Own({ pubkey }: { pubkey: string }) {
  const { list, busy, over, older } = useWebmarks(useMe(pubkey));
  const [adding, setAdding] = useState(false);
  const [find, setFind] = useState('');
  const [shown, showMore] = useShown();
  const found = find.trim() ? list.filter(({ mark }) => matches(mark, find)) : list;
  return (
    <div className="space-y-3 p-3">
      {list.length > 5 && <input type="search" value={find} onChange={e => setFind(e.target.value)} placeholder="Find in your bookmarks..." aria-label="Find in your bookmarks" className={FIELD} />}
      <Box title={list.length === 1 ? 'One web page' : `${list.length.toLocaleString()} web pages`} side={!adding && <Button onClick={() => setAdding(true)}><IconPlus size={14} /> Add a page</Button>}>
        {adding && <Row><WebmarkForm onDone={() => setAdding(false)} /></Row>}
        {found.slice(0, shown).map(({ event, mark }) => <OwnRow key={event.id} event={event} mark={mark} />)}
        {list.length === 0 && !adding && <Row className={quiet}>{busy ? 'Looking for your bookmarks...' : 'None yet. Add a page here, or open one next to Nostru and press Recommend this page to everyone.'}</Row>}
        {list.length > 0 && found.length === 0 && <Row className={quiet}>None of them has these words.</Row>}
      </Box>
      {list.length > 0 && <OlderPosts have={found.length} shown={shown} busy={busy} over={over} empty="" onShow={showMore} onLoad={older} />}
    </div>
  );
}

function Network({ pubkey }: { pubkey: string }) {
  const { list: follows } = useFollows(pubkey);
  const blocks = useBlocks();
  const mutes = useMutes();
  const people = useMemo(() => follows?.filter(one => one !== pubkey && !blocks.has(one) && !mutes.has(one)) ?? null, [follows, pubkey, blocks, mutes]);
  const { list, busy, over, older } = useWebmarks(people);
  const [shown, showMore] = useShown();
  if (people?.length === 0) return <p className="px-4 py-10 text-center text-sm text-zinc-400">You follow nobody yet.</p>;
  return (
    <>
      <PostList>{list.slice(0, shown).map(({ event }) => <NoteCard key={event.id} event={event} />)}</PostList>
      <OlderPosts have={list.length} shown={shown} busy={busy || !people} over={over} empty="Nobody you follow has recommended a web page yet." onShow={showMore} onLoad={older} />
    </>
  );
}

// Web pages that people recommend, in Saved
export function Webmarks({ pubkey }: { pubkey: string }) {
  const [whose, setWhose] = useState<'own' | 'network'>('own');
  return (
    <>
      <div className="space-y-2 px-3 pt-3">
        <Segmented wide label="Whose" options={[['own', 'Yours'], ['network', 'From people you follow']]} value={whose} onChange={setWhose} />
        <p className={`px-1 ${quiet}`}>{whose === 'own' ? 'Everyone can see these, also in other Nostr apps.' : 'Look at the address before you open one.'}</p>
      </div>
      {whose === 'own' ? <Own pubkey={pubkey} /> : <Network pubkey={pubkey} />}
    </>
  );
}

// On the open page: recommends it, or changes what the user said. The relays are asked for all bookmarks of the user,
// never for this page, so they do not learn which page is open.
export function RecommendPage({ pubkey, address, title }: { pubkey: string; address: string; title?: string }) {
  const { list } = useWebmarks(useMe(pubkey));
  const [open, setOpen] = useState(false);
  const old = list.find(({ mark }) => mark.address === address);
  if (open) return <div className="mt-2 rounded-md border border-zinc-200 px-3 py-2.5 dark:border-zinc-700"><WebmarkForm address={address} title={title} old={old} onDone={() => setOpen(false)} /></div>;
  return (
    <button type="button" onClick={() => setOpen(true)} className={`mt-1 flex items-center gap-1 text-xs hover:underline ${old ? 'text-accent' : 'text-zinc-400 hover:text-accent'}`}>
      <IconExternalLink size={13} /> {old ? 'You recommend this page to everyone. Change it' : 'Recommend this page to everyone'}
    </button>
  );
}
