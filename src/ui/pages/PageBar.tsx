import { useEffect } from 'react';
import { IconMessages } from '@tabler/icons-react';
import { savePageFollows } from '../../core/pages/cache';
import { recount } from '../../core/pages/refresh';
import { useNav } from '../context/NavContext';
import { useFollows, useWot } from '../feed/hooks';
import { useOpenPage, usePageComments, usePageCommentsOn } from './hooks';

// Above the feed in the side panel: what people say about the page next to it
export function PageBar({ pubkey }: { pubkey: string }) {
  const { push } = useNav();
  const on = usePageCommentsOn();
  const page = useOpenPage(on);
  const { list: follows } = useFollows(pubkey);
  useWot(pubkey, follows, on); // the list of the network, also for someone who never opens Global
  useEffect(() => { if (on && follows) void savePageFollows(pubkey, follows).then(() => recount(pubkey)); }, [on, follows, pubkey]);
  const { near } = usePageComments(pubkey, page?.address ?? null);
  if (!page) return null;
  const count = near.length;
  return (
    <button
      type="button"
      onClick={() => push({ view: 'page' })}
      className={`flex items-center gap-2 w-full px-4 py-2 text-xs text-left border-b border-zinc-100 dark:border-zinc-800 shrink-0 transition-colors ${
        count ? 'bg-accent/10 text-accent font-medium hover:bg-accent/20' : 'text-zinc-400 hover:text-accent'
      }`}
    >
      <IconMessages size={15} className="shrink-0" />
      <span className="truncate">{count === 0 ? 'Comment on this page' : count === 1 ? '1 comment on this page' : `${count} comments on this page`}</span>
    </button>
  );
}
