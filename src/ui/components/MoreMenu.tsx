import { useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import {
  IconBell, IconBookmark, IconBroadcast, IconDots, IconFiles, IconLayoutGrid, IconMail, IconMessages, IconNotes, IconPin, IconSearch, IconWallet,
} from '@tabler/icons-react';
import type { Place } from '../../core/store/level';
import type { Menu } from '../../core/store/theme';

export const PLACE_LOOKS: Record<Place, { icon: typeof IconBell; label: string }> = {
  feed: { icon: IconLayoutGrid, label: 'Feed' },
  notifications: { icon: IconBell, label: 'Notifications' },
  messages: { icon: IconMail, label: 'Messages' },
  live: { icon: IconBroadcast, label: 'Live' },
  notes: { icon: IconNotes, label: 'Notes' },
  pages: { icon: IconMessages, label: 'Web talk' },
  search: { icon: IconSearch, label: 'Search' },
  wallet: { icon: IconWallet, label: 'Wallet' },
  saved: { icon: IconBookmark, label: 'Saved' },
  drafts: { icon: IconFiles, label: 'Drafts' },
};

export const NewDot = ({ className = '' }: { className?: string }) => <span title="New" className={`h-2 w-2 shrink-0 rounded-full bg-accent ${className}`} />;

const ROW = 'flex w-full items-center gap-3 px-3 py-2 text-left text-sm transition-colors hover:bg-zinc-100 dark:hover:bg-zinc-800';

export interface MoreAction { icon: typeof IconBell; label: string; onPick: () => void }

// Everything that is not in the menu, with its name next to its sign
export function MoreMenu({ menu, narrow, places, signs, groups, foot, attention, onPlace, onKeep }: {
  menu: Menu;
  narrow: boolean;
  places: Place[];
  signs: Partial<Record<Place, ReactNode>>;
  groups: MoreAction[][];
  foot: { text: string; onPick: () => void };
  attention: boolean; // something new in here
  onPlace: (place: Place) => void;
  onKeep: (place: Place) => void;
}) {
  const [open, setOpen] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const beside = menu !== 'top';

  // Next to the button, but always whole on the screen
  useLayoutEffect(() => {
    if (!open || !button.current || !list.current) return;
    const at = button.current.getBoundingClientRect();
    const box = list.current;
    const top = beside ? at.top : at.bottom + 6;
    box.style.top = `${Math.max(8, Math.min(top, window.innerHeight - box.offsetHeight - 8))}px`;
    if (menu === 'left') box.style.left = `${at.right + 8}px`;
    else box.style.right = `${window.innerWidth - (beside ? at.left - 8 : at.right)}px`;
    box.querySelector('button')?.focus();
  }, [open, beside, menu]);

  const pick = (what: () => void) => { setOpen(false); what(); };
  const look = !beside ? `gap-1 text-xs ${narrow ? '' : 'px-1'}`
    : narrow ? 'justify-center rounded-lg py-2' : 'gap-3 rounded-lg px-3 py-2 text-sm';
  return (
    <>
      <button ref={button} type="button" onClick={() => setOpen(o => !o)} aria-expanded={open} aria-haspopup="true" title="More" aria-label={attention ? 'More, with something new' : 'More'}
        className={`relative flex shrink-0 items-center transition-colors ${look} ${open ? 'text-accent' : 'text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-300'}`}>
        <span className="relative"><IconDots size={18} />{attention && <NewDot className="absolute -right-1 -top-1" />}</span>
        {!narrow && <span>More</span>}
      </button>
      {open && (
        <>
          <div className="fixed inset-0 z-40" onClick={() => setOpen(false)} />
          <div ref={list} data-find-ignore role="group" aria-label="More" onKeyDown={e => { if (e.key === 'Escape') { e.stopPropagation(); setOpen(false); button.current?.focus(); } }}
            className="fixed z-50 max-h-[calc(100vh-1rem)] w-64 max-w-[calc(100vw-4.5rem)] overflow-y-auto rounded-xl border border-zinc-200 bg-white py-1.5 text-zinc-700 shadow-xl dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200">
            {places.map(place => {
              const { icon: Icon, label } = PLACE_LOOKS[place];
              return (
                <div key={place} className="flex items-center">
                  <button type="button" onClick={() => pick(() => onPlace(place))} className={ROW}>
                    <Icon size={17} className="shrink-0 text-zinc-400" /><span className="min-w-0 flex-1 truncate">{label}</span>{signs[place]}
                  </button>
                  <button type="button" onClick={() => onKeep(place)} title={`Keep ${label} in the menu`} aria-label={`Keep ${label} in the menu`}
                    className="shrink-0 px-3 py-2 text-zinc-400 transition-colors hover:text-accent"><IconPin size={15} /></button>
                </div>
              );
            })}
            {groups.filter(g => g.length > 0).map((group, i) => (
              <div key={i} className={i > 0 || places.length > 0 ? 'mt-1.5 border-t border-zinc-100 pt-1.5 dark:border-zinc-800' : ''}>
                {group.map(({ icon: Icon, label, onPick }) => (
                  <button key={label} type="button" onClick={() => pick(onPick)} className={ROW}><Icon size={17} className="shrink-0 text-zinc-400" /><span>{label}</span></button>
                ))}
              </div>
            ))}
            <button type="button" onClick={() => pick(foot.onPick)} className="mt-1.5 block w-full border-t border-zinc-100 px-3 pb-1 pt-2.5 text-left text-xs text-zinc-400 transition-colors hover:text-accent dark:border-zinc-800">{foot.text}</button>
          </div>
        </>
      )}
    </>
  );
}
