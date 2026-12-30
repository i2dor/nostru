import { useEffect } from 'react';
import { IconMessages, IconNotes } from '@tabler/icons-react';
import { savePageFollows } from '../../core/pages/cache';
import { HIGHLIGHT_KIND } from '../../core/pages/highlights';
import { recount } from '../../core/pages/refresh';
import { useNav } from '../context/NavContext';
import { useFollows, useWot } from '../feed/hooks';
import { useNotesAbout, useOpenPage, usePageComments, usePageCommentsOn } from './hooks';

// Above the feed in the side panel: what people say about the page next to it
export function PageBar({ pubkey }: { pubkey: string }) {
  const { push } = useNav();
  const on = usePageCommentsOn();
  const page = useOpenPage(on);
  const { list: follows } = useFollows(pubkey);
  useWot(pubkey, follows, on); // the list of the network, also for someone who never opens Global
  useEffect(() => { if (on && follows) void savePageFollows(pubkey, follows).then(() => recount(pubkey)); }, [on, follows, pubkey]);
  const { near, others } = usePageComments(pubkey, page?.address ?? null);
  const mine = useNotesAbout(pubkey, page?.address ?? null).length;
  if (!page) return null;
  const count = near.length;
  const marks = near.filter(event => event.kind === HIGHLIGHT_KIND).length;
  const some = (n: number, one: string) => (n === 0 ? '' : `${n} ${one}${n === 1 ? '' : 's'}`);
  const words = [some(count - marks, 'comment'), some(marks, 'highlight')].filter(Boolean).join(' and ');
  return (
    <button
      type="button"
      onClick={() => push({ view: 'page' })}
      className={`flex items-center gap-2 w-full px-4 py-2 text-xs text-left border-b border-zinc-100 dark:border-zinc-800 shrink-0 transition-colors ${
        count ? 'bg-accent/10 text-accent font-medium hover:bg-accent/20' : 'text-zinc-400 hover:text-accent'
      }`}
    >
      {/* The same sign as on the Nostru icon of Chrome */}
      <span className={`shrink-0 rounded p-0.5 ${count ? 'bg-green-700 text-white' : ''}`}><IconMessages size={13} /></span>
      <span className="truncate">{count > 0 ? `${words} on this page` : others.length > 0 ? `Comment on this page (${others.length} from outside your network)` : 'Comment on this page'}</span>
      {mine > 0 && <span title="Your notes about this page" className="ml-auto shrink-0 inline-flex items-center gap-1 text-accent"><IconNotes size={13} /> {some(mine, 'note')}</span>}
    </button>
  );
}
