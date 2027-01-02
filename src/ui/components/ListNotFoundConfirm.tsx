import type { ListNotFoundError } from '../../core/events/lists';

interface Props {
  error: ListNotFoundError;
  kindLabel?: string; // e.g. "follow list", "mute list", "profile"
  onConfirm: () => void;
  onCancel: () => void;
}

export function ListNotFoundConfirm({ error, kindLabel = 'list', onConfirm, onCancel }: Props) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40">
      <div className="mx-4 max-w-sm rounded-lg bg-white p-5 shadow-lg dark:bg-zinc-800">
        <p className="mb-1 text-sm font-medium text-zinc-900 dark:text-zinc-100">
          Your relays have no {kindLabel} of this account.
        </p>
        <p className="mb-4 text-sm text-zinc-500 dark:text-zinc-400">
          {error.responded < error.total
            ? `${error.responded} of ${error.total} relays answered. If you never made one, go on. If you did, press Cancel and try again later: a relay that did not answer may still have it, and a new one would take its place.`
            : 'All of them answered. If you never made one, go on. If you did, it may be with another account of yours, or on relays that are not on your list.'}
        </p>
        <div className="flex gap-3 justify-end">
          <button
            type="button"
            onClick={onCancel}
            className="rounded px-3 py-1.5 text-sm text-zinc-600 hover:bg-zinc-100 dark:text-zinc-400 dark:hover:bg-zinc-700"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={onConfirm}
            className="rounded bg-purple-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-purple-700"
          >
            Create new {kindLabel}
          </button>
        </div>
      </div>
    </div>
  );
}

interface UncertainProps {
  responded: number;
  total: number;
}

export function UncertainRelaysNotice({ responded, total }: UncertainProps) {
  return (
    <p className="text-sm text-amber-600 dark:text-amber-400">
      Not enough relays answered ({responded}/{total}). Nothing was published. Settings, Relays and servers shows which ones are not connected.
    </p>
  );
}
