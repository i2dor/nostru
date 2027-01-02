import { useEffect, useState } from 'react';
import { IconBookmark } from '@tabler/icons-react';
import type { NDKEvent } from '@nostr-dev-kit/ndk';
import { useNDK } from '../../core/ndk';
import { useBookmarks } from '../feed/hooks';
import { useAccount } from '../context/AccountContext';
import { OpenItems } from '../components/OpenItems';
import { NoteCard } from '../components/NoteCard';
import { PostList, Tabs } from '../components/parts';
import { Webmarks } from '../pages/webmarks';

function Spinner() {
  return (
    <div className="flex justify-center py-8">
      <div className="w-5 h-5 rounded-full border-2 border-accent border-t-transparent animate-spin" />
    </div>
  );
}

function Posts({ me }: { me: string }) {
  const { ndk } = useNDK();
  const bookmarks = useBookmarks();
  const [events, setEvents] = useState<NDKEvent[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!ndk || bookmarks.size === 0) { setEvents([]); return; }
    setLoading(true);
    ndk.fetchEvents({ ids: [...bookmarks] }).then(evSet => {
      const sorted = Array.from(evSet).sort((a, b) => (b.created_at ?? 0) - (a.created_at ?? 0));
      setEvents(sorted);
      setLoading(false);
    }).catch(() => setLoading(false));
  }, [ndk, bookmarks]);

  if (loading) return <Spinner />;

  if (bookmarks.size === 0) {
    return (
      <div className="flex flex-col items-center justify-center gap-2 py-16 text-zinc-400">
        <IconBookmark size={32} strokeWidth={1.5} />
        <p className="text-sm">No bookmarks yet</p>
        <p className="text-xs text-center px-8">Tap the bookmark icon on any note to save it here</p>
      </div>
    );
  }

  return (
    <>
      <div className="px-4 pt-3"><OpenItems pubkey={me} list="bookmarks" /></div>
      <PostList>{events.map(ev => <NoteCard key={ev.id} event={ev} />)}</PostList>
    </>
  );
}

const TABS = [{ id: 'posts', name: 'Posts' }, { id: 'web', name: 'Web pages' }] as const;

export function BookmarksScreen() {
  const { session } = useAccount();
  const me = session.status === 'unlocked' ? session.account.pubkey : '';
  const [tab, setTab] = useState<(typeof TABS)[number]['id']>('posts');
  return (
    <div className="flex h-full flex-col">
      <Tabs label="What you saved" tabs={TABS} now={tab} onChange={setTab} />
      <div className="min-h-0 flex-1 overflow-y-auto">{tab === 'posts' ? <Posts me={me} /> : me && <Webmarks key={me} pubkey={me} />}</div>
    </div>
  );
}
