import { IconPlus, IconX } from '@tabler/icons-react';
import { MAX_ANSWERS, MIN_ANSWERS, type NewPoll } from '../../core/events/poll';

const HOUR = 3600;
const LASTS: { label: string; seconds: number | null }[] = [
  { label: 'an hour', seconds: HOUR },
  { label: 'a day', seconds: 24 * HOUR },
  { label: '3 days', seconds: 3 * 24 * HOUR },
  { label: 'a week', seconds: 7 * 24 * HOUR },
  { label: 'a month', seconds: 30 * 24 * HOUR },
  { label: 'no end', seconds: null },
];
const LONGEST = 100; // characters of an answer

// The answers of a new poll. The question is the text of the post.
export function PollEditor({ poll, onChange, onRemove, missing, busy }: {
  poll: NewPoll; onChange: (poll: NewPoll) => void; onRemove: () => void; missing: string; busy: boolean;
}) {
  const { answers } = poll;
  const set = (i: number, text: string) => onChange({ ...poll, answers: answers.map((a, j) => (j === i ? text : a)) });
  return (
    <div className="space-y-2 rounded-lg border border-zinc-200 dark:border-zinc-700 p-2.5">
      <div className="flex items-center justify-between">
        <p className="text-xs font-medium">Poll</p>
        <button type="button" onClick={onRemove} disabled={busy} aria-label="Remove the poll" title="Remove the poll" className="text-zinc-400 hover:text-red-500"><IconX size={14} /></button>
      </div>
      {answers.map((answer, i) => (
        <div key={i} className="flex items-center gap-2">
          <input
            value={answer}
            maxLength={LONGEST}
            disabled={busy}
            onChange={e => set(i, e.target.value)}
            placeholder={`Answer ${i + 1}`}
            aria-label={`Answer ${i + 1}`}
            className="min-w-0 flex-1 rounded-lg bg-zinc-100 dark:bg-zinc-800 px-3 py-1.5 text-sm focus:outline-none placeholder:text-zinc-400"
          />
          {answers.length > MIN_ANSWERS && (
            <button type="button" disabled={busy} onClick={() => onChange({ ...poll, answers: answers.filter((_, j) => j !== i) })} aria-label={`Remove answer ${i + 1}`} className="text-zinc-400 hover:text-red-500">
              <IconX size={13} />
            </button>
          )}
        </div>
      ))}
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-zinc-500 dark:text-zinc-400">
        {answers.length < MAX_ANSWERS && (
          <button type="button" disabled={busy} onClick={() => onChange({ ...poll, answers: [...answers, ''] })} className="flex items-center gap-1 text-accent hover:underline">
            <IconPlus size={12} /> Add an answer
          </button>
        )}
        <label className="flex items-center gap-1.5">
          <input type="checkbox" checked={poll.multiple} disabled={busy} onChange={e => onChange({ ...poll, multiple: e.target.checked })} className="accent-accent" />
          Several answers allowed
        </label>
        <label className="flex items-center gap-1.5">
          Open for
          <select
            value={String(poll.lasts)}
            disabled={busy}
            onChange={e => onChange({ ...poll, lasts: e.target.value === 'null' ? null : Number(e.target.value) })}
            className="rounded bg-zinc-100 dark:bg-zinc-800 px-1.5 py-1 text-xs focus:outline-none"
          >
            {LASTS.map(({ label, seconds }) => <option key={label} value={String(seconds)}>{label}</option>)}
          </select>
        </label>
      </div>
      <p className="text-xs text-zinc-400">{missing || 'Votes are public. A poll cannot be changed after it is posted.'}</p>
    </div>
  );
}
