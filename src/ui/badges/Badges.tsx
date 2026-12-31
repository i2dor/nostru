import { useEffect, useState } from 'react';
import { IconX } from '@tabler/icons-react';
import { useNDK } from '../../core/ndk';
import { runListAction } from '../../core/events/listAction';
import { wearBadges } from '../../core/badges/give';
import { pictureOf, titleOf, type Held } from '../../core/badges/badges';
import { useListActionConfirm } from '../context/ListActionContext';
import { useBadgesOf } from './hooks';

// Beside a name: the rarest badge that somebody wears. The one for a single key is there already, as its own mark.
export function BadgeMark({ pubkey, size = 16 }: { pubkey: string; size?: number }) {
  const held = useBadgesOf(pubkey).find(one => one.worn && !one.badge.only);
  if (!held) return null;
  return <img src={pictureOf(held.badge.id)} width={size} height={size} alt={titleOf(held)} title={titleOf(held)} className="shrink-0" />;
}

// On a profile: all of them, and for the owner also those taken off
export function BadgeRow({ pubkey, isSelf }: { pubkey: string; isSelf: boolean }) {
  const all = useBadgesOf(pubkey);
  const [open, setOpen] = useState<string | null>(null);
  const shown = all.filter(held => held.worn || isSelf);
  const picked = shown.find(held => held.award === open);
  if (shown.length === 0) return null;
  return (
    <div className="flex flex-wrap gap-1.5 pt-1">
      {shown.map(held => (
        <button key={held.award} type="button" onClick={() => setOpen(held.award)} title={held.badge.about}
          className={`flex items-center gap-1.5 rounded-full border border-zinc-200 py-0.5 pl-1 pr-2.5 text-xs font-medium transition-colors hover:border-zinc-300 dark:border-zinc-700 dark:hover:border-zinc-500 ${held.worn ? '' : 'opacity-50 grayscale'}`}>
          <img src={pictureOf(held.badge.id)} width={24} height={24} alt="" /> {titleOf(held)}
        </button>
      ))}
      {picked && <BadgeCard held={picked} all={all} isSelf={isSelf} onClose={() => setOpen(null)} />}
    </div>
  );
}

function BadgeCard({ held, all, isSelf, onClose }: { held: Held; all: Held[]; isSelf: boolean; onClose: () => void }) {
  const { ndk } = useNDK();
  const confirm = useListActionConfirm();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => {
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [onClose]);

  const wear = async (on: boolean) => {
    if (!ndk || busy) return;
    setBusy(true);
    setError('');
    const worn = all.filter(one => (one.award === held.award ? on : one.worn));
    await runListAction({ publish: force => wearBadges(ndk, worn, force), confirm, revert: () => {}, onError: setError });
    setBusy(false);
  };

  const button = 'rounded-full px-4 py-1.5 text-xs font-medium disabled:opacity-50 transition-colors';
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" onClick={onClose}>
      <div role="dialog" aria-modal="true" aria-label={titleOf(held)} onClick={e => e.stopPropagation()}
        className="relative flex w-full max-w-xs flex-col items-center gap-2 rounded-2xl bg-white p-6 text-center shadow-xl dark:bg-zinc-900">
        <button type="button" onClick={onClose} aria-label="Close" autoFocus className="absolute right-3 top-3 text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-200"><IconX size={16} /></button>
        <img src={pictureOf(held.badge.id)} width={160} height={160} alt="" />
        <p className="text-lg font-bold">{titleOf(held)}</p>
        <p className="text-sm text-zinc-500 dark:text-zinc-400">{held.badge.about}</p>
        <p className="text-xs text-zinc-400">Given on {new Date(held.at * 1000).toLocaleDateString(undefined, { dateStyle: 'long' })} by the maker of Nostru</p>
        {isSelf && (
          <div className="flex flex-wrap justify-center gap-2 pt-2">
            {!held.listed && <button type="button" disabled={busy} onClick={() => void wear(true)} className={`${button} bg-accent text-white hover:bg-accent/90`}>{held.worn ? 'Show it in other apps too' : 'Wear it'}</button>}
            {held.worn && <button type="button" disabled={busy} onClick={() => void wear(false)} className={`${button} border border-zinc-300 text-zinc-600 hover:border-zinc-400 dark:border-zinc-600 dark:text-zinc-300`}>Take it off</button>}
          </div>
        )}
        {busy && <p className="text-xs text-zinc-400">One moment...</p>}
        {error && <p role="alert" className="text-xs text-red-500">{error}</p>}
      </div>
    </div>
  );
}
