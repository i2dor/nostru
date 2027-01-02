import { IconClock } from '@tabler/icons-react';
import { LASTS } from '../../core/dm/expiry';

// How long what one writes here stays
export function DisappearPick({ lasts, onChange, disabled }: { lasts: number; onChange: (lasts: number) => void; disabled: boolean }) {
  return (
    <label title="When your messages disappear" className={`mb-1.5 flex w-fit max-w-full items-center gap-1 text-xs ${lasts ? 'text-accent' : 'text-zinc-400'}`}>
      <IconClock size={13} className="shrink-0" />
      <select value={lasts} onChange={e => onChange(Number(e.target.value))} disabled={disabled} aria-label="When your messages disappear"
        className="min-w-0 cursor-pointer rounded bg-transparent hover:text-accent focus:outline-none focus-visible:ring-1 focus-visible:ring-accent">
        {LASTS.map(([time, name]) => <option key={time} value={time} className="bg-white text-zinc-900 dark:bg-zinc-900 dark:text-zinc-100">{name}</option>)}
      </select>
    </label>
  );
}
