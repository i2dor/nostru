import { useMemo, useState, type ReactNode } from 'react';
import { forField, fromField, reminderChoices } from '../../core/dm/reminders';
import { exactTime } from '../../core/time';

// A day and an hour that are still to come: one click for what most people mean, or a field
export function TimePicker({ onPick, onCancel, busy, children }: { onPick: (at: number) => void; onCancel: () => void; busy?: boolean; children?: ReactNode }) {
  const choices = useMemo(() => reminderChoices(), []);
  const [value, setValue] = useState(() => forField(choices.at(-2)!.at));
  const at = fromField(value);
  return (
    <div className="space-y-1.5 text-xs">
      <p className="flex flex-wrap gap-1.5">
        {choices.map(({ name, at: when }) => (
          <button key={name} type="button" disabled={busy} onClick={() => onPick(when)} title={exactTime(when)}
            className="px-2.5 py-1 rounded-full bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300 hover:text-accent disabled:opacity-40 transition-colors">{name}</button>
        ))}
      </p>
      <form onSubmit={e => { e.preventDefault(); if (at) onPick(at); }} className="flex flex-wrap items-center gap-2">
        <input type="datetime-local" value={value} onChange={e => setValue(e.target.value)} aria-label="Day and time"
          className="min-w-0 px-2 py-1 text-xs rounded border border-zinc-200 dark:border-zinc-700 bg-transparent focus:outline-none focus:ring-1 focus:ring-accent" />
        <button type="submit" disabled={!at || busy} className="text-accent hover:underline disabled:opacity-40">Set</button>
        {children}
        <button type="button" onClick={onCancel} disabled={busy} className="text-zinc-400 hover:underline disabled:opacity-40">Cancel</button>
      </form>
    </div>
  );
}
