import { useEffect, useMemo, useState } from 'react';
import { IconArrowsSort, IconMessageCircle } from '@tabler/icons-react';
import type { NostrEvent } from 'nostr-tools';
import { encodePubkey, truncateNpub } from '../../core/keys';
import { openWithComments } from '../../core/openPages';
import { refreshPages } from '../../core/pages/refresh';
import { shortAddress } from '../../core/pages/address';
import { HIGHLIGHT_KIND } from '../../core/pages/highlights';
import { talkedPages, type TalkedPage } from '../../core/pages/talked';
import { exactTime, relativeTime } from '../../core/time';
import { useBlocks, useConfiguredRelays, useMutes, useProfile } from '../feed/hooks';
import { Box, Label, ROW_BUTTON, Tabs } from '../components/parts';
import { usePageCache } from './hooks';

const FIRST = 8; // on a screen of its own, more
const SORTS = { newest: 'Newest', most: 'Most comments' } as const;
type Sort = keyof typeof SORTS;

function PageRow({ page }: { page: TalkedPage }) {
  const { last, count, fresh, wrote } = page;
  const profile = useProfile(last.pubkey, false, true);
  const name = profile?.displayName || profile?.name || truncateNpub(encodePubkey(last.pubkey));
  const [site, ...path] = shortAddress(page.address).split('/');
  const words = last.content.replace(/\s+/g, ' ').trim().slice(0, 160);
  return (
    <button type="button" onClick={() => void openWithComments(page.address)} title={`Open ${page.address} with its comments`} className={ROW_BUTTON}>
      <span className="flex items-center gap-2 text-sm">
        <span className="min-w-0 truncate"><span className="font-semibold text-accent">{site}</span>{path.length > 0 && <span className="text-zinc-500 dark:text-zinc-400">/{path.join('/')}</span>}</span>
        {fresh > 0 && <Label strong>{fresh} new</Label>}
        {wrote && fresh === 0 && <Label>You wrote</Label>}
        <span className="ml-auto flex shrink-0 items-center gap-1 text-xs tabular-nums text-zinc-500 dark:text-zinc-400"><IconMessageCircle size={14} /> {count.toLocaleString()}</span>
      </span>
      <span className="mt-0.5 block truncate text-xs text-zinc-500 dark:text-zinc-400">
        {name} {last.kind === HIGHLIGHT_KIND ? 'highlighted' : 'commented'} <span title={exactTime(last.created_at)}>{relativeTime(last.created_at)}</span>{words && `: ${words}`}
      </span>
    </button>
  );
}

// The web pages that people talk about now. It comes from what is on this computer already, so no relay learns anything.
// without: the page that is open. alone: on a screen of its own, which has its name on top
export function TalkedPages({ pubkey, without, alone }: { pubkey: string; without?: string | null; alone?: boolean }) {
  const { events, network } = usePageCache(pubkey);
  const blocks = useBlocks();
  const mutes = useMutes();
  const relays = useConfiguredRelays()?.join(' ') ?? '';
  const [who, setWho] = useState<'network' | 'everyone' | 'mine' | null>(null); // null until the user chooses
  const [sort, setSort] = useState<Sort>('newest');
  const [all, setAll] = useState(false);
  useEffect(() => { if (relays) void refreshPages(pubkey, relays.split(' ')).catch(() => { /* what is there stays */ }); }, [pubkey, relays]);

  const lists = useMemo(() => {
    const seen = (one: string) => !blocks.has(one) && !mutes.has(one);
    const among = (list: NostrEvent[], counts: (one: string) => boolean) => talkedPages(list, pubkey, counts).filter(page => page.key !== without);
    const everyone = among(events, seen);
    return { network: among(events, one => network.has(one) && seen(one)).filter(page => page.others > 0), everyone, mine: everyone.filter(page => page.wrote) };
  }, [events, network, blocks, mutes, pubkey, without]);
  const now = who ?? (lists.network.length > 0 ? 'network' : 'everyone');
  const pages = useMemo(() => (sort === 'most' ? [...lists[now]].sort((a, b) => b.count - a.count) : lists[now]), [lists, now, sort]); // they come with the newest first
  const first = alone ? 25 : FIRST;
  if (lists.everyone.length === 0) return alone ? <p className="px-4 py-10 text-center text-sm text-zinc-400">Nobody wrote about a web page lately, or Nostru is still looking. Open a page next to Nostru and be the first.</p> : null;
  const tabs = [
    ...(lists.network.length > 0 ? [{ id: 'network' as const, name: 'Your network', count: lists.network.length }] : []),
    { id: 'everyone' as const, name: 'Everyone', count: lists.everyone.length },
    ...(lists.mine.length > 0 ? [{ id: 'mine' as const, name: 'Where you wrote', count: lists.mine.length }] : []),
  ];
  return (
    <section>
      {!alone && <h3 className="px-4 pt-3 text-sm font-medium">Web talk</h3>}
      <Tabs label="Whose words" tabs={tabs} now={now} onChange={setWho} />
      <div className="space-y-2 p-3">
        {now === 'everyone' && <p className="px-1 text-xs text-zinc-400">Also from people you do not know. Look at the address before you open one.</p>}
        <Box title={`${pages.length.toLocaleString()} ${pages.length === 1 ? 'page' : 'pages'}`} side={pages.length > 1 && (
          <button type="button" onClick={() => setSort(s => (s === 'newest' ? 'most' : 'newest'))} title={`Put ${sort === 'newest' ? 'those with the most comments' : 'the newest'} first`}
            className="flex shrink-0 items-center gap-1 text-xs text-zinc-500 transition-colors hover:text-accent dark:text-zinc-400"><IconArrowsSort size={13} /> {SORTS[sort]}</button>
        )}>
          {pages.slice(0, all ? 100 : first).map(page => <PageRow key={page.key} page={page} />)}
          {pages.length > first && !all && <button type="button" onClick={() => setAll(true)} className={`${ROW_BUTTON} text-center text-xs text-accent`}>Show more</button>}
        </Box>
      </div>
    </section>
  );
}
