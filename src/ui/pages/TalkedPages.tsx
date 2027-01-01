import { useEffect, useMemo, useState } from 'react';
import { IconExternalLink, IconPencil } from '@tabler/icons-react';
import type { NostrEvent } from 'nostr-tools';
import { encodePubkey, truncateNpub } from '../../core/keys';
import { openWithComments } from '../../core/openPages';
import { refreshPages } from '../../core/pages/refresh';
import { shortAddress } from '../../core/pages/address';
import { HIGHLIGHT_KIND } from '../../core/pages/highlights';
import { talkedPages, type TalkedPage } from '../../core/pages/talked';
import { exactTime, relativeTime } from '../../core/time';
import { useBlocks, useConfiguredRelays, useMutes, useProfile } from '../feed/hooks';
import { usePageCache } from './hooks';

const FIRST = 8; // on a screen of its own, more
const tab = (on: boolean) => `rounded-full px-2.5 py-1 text-xs transition-colors ${on ? 'bg-accent text-white' : 'bg-zinc-100 text-zinc-500 hover:text-accent dark:bg-zinc-800'}`;

function PageRow({ page }: { page: TalkedPage }) {
  const { last, count, fresh, wrote } = page;
  const profile = useProfile(last.pubkey, false, true);
  const name = profile?.displayName || profile?.name || truncateNpub(encodePubkey(last.pubkey));
  const [site, ...path] = shortAddress(page.address).split('/');
  return (
    <button type="button" onClick={() => void openWithComments(page.address)} title={`Open ${page.address} with its comments`}
      className="block w-full border-b border-zinc-100 px-4 py-2.5 text-left transition-colors hover:bg-zinc-50 dark:border-zinc-800 dark:hover:bg-zinc-900/50">
      <span className="flex items-center gap-1.5 text-sm">
        <span className="min-w-0 truncate"><span className="font-medium">{site}</span>{path.length > 0 && <span className="text-zinc-400">/{path.join('/')}</span>}</span>
        <IconExternalLink size={13} className="shrink-0 text-zinc-400" />
        <span className="ml-auto flex shrink-0 items-center gap-1.5 text-xs text-zinc-400">
          {wrote && <IconPencil size={12} aria-label="You wrote here" />}
          {fresh > 0 && <span className="rounded-full bg-accent/10 px-1.5 font-medium text-accent">{fresh} new</span>}
          {count}
        </span>
      </span>
      <span className="mt-0.5 block truncate text-xs text-zinc-500 dark:text-zinc-400">
        {name}{last.kind === HIGHLIGHT_KIND ? ' highlighted' : ''}: {last.content.replace(/\s+/g, ' ').slice(0, 160)}
        <span title={exactTime(last.created_at)} className="text-zinc-400"> · {relativeTime(last.created_at)}</span>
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
  const [all, setAll] = useState(false);
  useEffect(() => { if (relays) void refreshPages(pubkey, relays.split(' ')).catch(() => { /* what is there stays */ }); }, [pubkey, relays]);

  const lists = useMemo(() => {
    const seen = (one: string) => !blocks.has(one) && !mutes.has(one);
    const among = (list: NostrEvent[], counts: (one: string) => boolean) => talkedPages(list, pubkey, counts).filter(page => page.key !== without);
    const everyone = among(events, seen);
    return { network: among(events, one => network.has(one) && seen(one)).filter(page => page.others > 0), everyone, mine: everyone.filter(page => page.wrote) };
  }, [events, network, blocks, mutes, pubkey, without]);
  const now = who ?? (lists.network.length > 0 ? 'network' : 'everyone');
  const pages = lists[now];
  const first = alone ? 25 : FIRST;
  if (lists.everyone.length === 0) return alone ? <p className="px-4 py-10 text-center text-sm text-zinc-400">Nobody wrote about a web page lately, or Nostru is still looking. Open a page next to Nostru and be the first.</p> : null;
  return (
    <section>
      <div className="flex flex-wrap items-center gap-1.5 border-b border-zinc-100 px-4 py-2.5 dark:border-zinc-800">
        {!alone && <h3 className="mr-auto text-sm font-medium">Web talk</h3>}
        {lists.network.length > 0 && <button type="button" aria-pressed={now === 'network'} onClick={() => setWho('network')} className={tab(now === 'network')}>Your network</button>}
        <button type="button" aria-pressed={now === 'everyone'} onClick={() => setWho('everyone')} className={tab(now === 'everyone')}>Everyone</button>
        {lists.mine.length > 0 && <button type="button" aria-pressed={now === 'mine'} onClick={() => setWho('mine')} className={tab(now === 'mine')}>Where you wrote</button>}
      </div>
      {now === 'everyone' && <p className="px-4 pt-2 text-xs text-zinc-400">Also from people you do not know. Look at the address before you open one.</p>}
      {pages.slice(0, all ? 100 : first).map(page => <PageRow key={page.key} page={page} />)}
      {pages.length > first && !all && <button type="button" onClick={() => setAll(true)} className="block w-full px-4 py-2.5 text-xs text-accent hover:underline">Show more</button>}
    </section>
  );
}
