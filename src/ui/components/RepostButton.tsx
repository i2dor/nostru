import { useState } from 'react';
import { IconBlockquote, IconRepeat } from '@tabler/icons-react';

const itemClass = 'w-full text-left px-3 py-1.5 text-xs hover:bg-zinc-50 dark:hover:bg-zinc-800 disabled:opacity-50 transition-colors flex items-center gap-2';

// Passes a post on as it is, or with a few words of one's own
export function RepostButton({ count, reposted, onRepost, onQuote }: {
  count: number;
  reposted: boolean;
  onRepost: () => void;
  onQuote: (() => void) | null;
}) {
  const [open, setOpen] = useState(false);
  const pick = (work: () => void) => (e: React.MouseEvent) => {
    e.stopPropagation();
    setOpen(false);
    work();
  };
  return (
    <div className="relative">
      <button type="button" onClick={pick(() => setOpen(!open))} aria-label="Repost or quote" title="Repost or quote" aria-expanded={open}
        className={`flex items-center gap-1.5 transition-colors ${reposted ? 'text-green-500' : 'text-zinc-400 hover:text-green-500'}`}>
        <IconRepeat size={15} />{count > 0 && <span className="text-xs tabular-nums">{count}</span>}
      </button>
      {open && (
        <>
          <div className="fixed inset-0 z-40" onClick={pick(() => {})} />
          <div className="absolute left-0 top-full mt-1 w-36 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 rounded-lg shadow-lg py-1 z-50">
            <button type="button" onClick={pick(onRepost)} disabled={reposted} className={itemClass}>
              <IconRepeat size={12} /> {reposted ? 'Reposted' : 'Repost'}
            </button>
            {onQuote && (
              <button type="button" onClick={pick(onQuote)} className={itemClass}>
                <IconBlockquote size={12} /> Quote
              </button>
            )}
          </div>
        </>
      )}
    </div>
  );
}
