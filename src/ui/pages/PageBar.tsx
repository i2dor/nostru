import { useEffect } from 'react';
import { IconMessages, IconNotes } from '@tabler/icons-react';
import { shortAddress } from '../../core/pages/address';
import { savePageFollows } from '../../core/pages/cache';
import { HIGHLIGHT_KIND } from '../../core/pages/highlights';
import { everyoneFirst } from '../../core/pages/newcomer';
import { recount } from '../../core/pages/refresh';
import { getPagesOffered, setPagesOffered } from '../../core/store/settings';
import { useNav } from '../context/NavContext';
import { useFollows, useStoredFlag, useWot } from '../feed/hooks';
import { TurnOn } from './TurnOn';
import { useNotesAbout, useOpenPage, usePageComments, usePageCommentsOn } from './hooks';

// Above the feed in the side panel: what people say about the page next to it. Always there, also while it is off:
// otherwise nobody would learn that web pages can have comments.
export function PageBar({ pubkey }: { pubkey: string }) {
  const { push } = useNav();
  const state = usePageCommentsOn();
  const on = state === true;
  const offered = useStoredFlag('settings', getPagesOffered);
  const page = useOpenPage(on);
  const { list: follows } = useFollows(pubkey);
  useWot(pubkey, follows, on); // the list of the network, also for someone who never opens Global
  useEffect(() => { if (on && follows) void savePageFollows(pubkey, follows).then(() => recount(pubkey)); }, [on, follows, pubkey]);
  const { near, others } = usePageComments(pubkey, page?.address ?? null);
  const mine = useNotesAbout(pubkey, page?.address ?? null).length;
  if (state === false && !offered) return <TurnOn onDone={() => push({ view: 'page' })} onLater={() => void setPagesOffered(true)} />;
  if (state === null || (on && !page)) return null;
  const shown = everyoneFirst(near, others, pubkey) ? [...near, ...others] : near;
  const count = shown.length;
  const marks = shown.filter(event => event.kind === HIGHLIGHT_KIND).length;
  const some = (n: number, one: string) => (n === 0 ? '' : `${n} ${one}${n === 1 ? '' : 's'}`);
  const words = [some(count - marks, 'comment'), some(marks, 'highlight')].filter(Boolean).join(' and ');
  return (
    <button
      type="button"
      onClick={() => push({ view: 'page' })}
      className={`flex items-center gap-2 w-full px-4 py-2 text-xs text-left border-b border-zinc-100 dark:border-zinc-800 shrink-0 transition-colors ${
        count ? 'bg-accent/10 text-accent font-medium hover:bg-accent/20' : 'text-zinc-500 hover:text-accent dark:text-zinc-400'
      }`}
    >
      {/* The same sign as on the Nostru icon of Chrome */}
      <span className={`shrink-0 rounded p-0.5 ${near.length ? 'bg-green-700 text-white' : ''}`}><IconMessages size={13} /></span>
      {/* Named, because "this page" could also be the panel itself */}
      <span className="min-w-0 flex-1">
        <span className="block truncate">{words || 'Comment'} on the open web page</span>
        {page && <span className="block truncate text-[11px] font-normal text-zinc-500 dark:text-zinc-400">{[page.title, shortAddress(page.address).split('/')[0]].filter(Boolean).join(' · ')}</span>}
      </span>
      {mine > 0 && <span title="Your notes about this page" className="shrink-0 inline-flex items-center gap-1 text-accent"><IconNotes size={13} /> {some(mine, 'note')}</span>}
    </button>
  );
}
