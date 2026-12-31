import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { IconCheck, IconDeviceMobile } from '@tabler/icons-react';
import { actionLabel } from '../../core/nip07/policy';
import { lastAnswered, waitingNow, watchSites, watchWaiting, type Waiting } from '../../core/remote/waiting';

const SIGNED_MS = 5000;
const QUIET_MS = 800; // what the signer app allows by itself is answered sooner

// Says, on every screen, that something waits for the user on the phone
export function PhoneBubble() {
  const own = useSyncExternalStore(watchWaiting, waitingNow);
  const [sites, setSites] = useState<Waiting[]>([]);
  useEffect(() => watchSites(setSites), []);

  const all = [...own, ...sites];
  const first = all[0];
  const [shown, setShown] = useState<string | null>(null); // the question that has waited long enough
  const id = first?.id;
  useEffect(() => {
    if (!id) return;
    const timer = setTimeout(() => setShown(id), QUIET_MS);
    return () => clearTimeout(timer);
  }, [id]);

  // Many apps sign at once what the user allowed for good. Without a word it would look as if nobody had signed.
  const [signed, setSigned] = useState(false);
  const seen = useRef<Waiting | null>(null); // the question that the bubble showed
  useEffect(() => {
    if (first && shown === first.id) { seen.current = first; setSigned(false); return; }
    const before = seen.current;
    if (!before || first?.id === before.id) return;
    seen.current = null;
    if (before.site || !before.action.startsWith('sign:') || lastAnswered() !== before.id) return;
    setSigned(true);
  }, [first, shown]);
  useEffect(() => {
    if (!signed) return;
    const timer = setTimeout(() => setSigned(false), SIGNED_MS);
    return () => clearTimeout(timer);
  }, [signed]);

  if (!first || shown !== first.id) {
    if (!signed) return null;
    return (
      <div role="status" data-find-ignore className="fixed inset-x-4 top-14 z-[60] mx-auto flex max-w-sm items-center gap-3 rounded-2xl border border-accent/30 bg-white px-4 py-3 text-xs shadow-lg dark:bg-zinc-900">
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-accent/10 text-accent"><IconCheck size={18} /></span>
        <div className="min-w-0 flex-1 space-y-0.5">
          <p className="font-medium">Signed by your signer app</p>
          <p className="text-zinc-500">If it did not ask you, you allowed this for good. You can change that in the app.</p>
        </div>
      </div>
    );
  }
  return (
    <div role="status" data-find-ignore className="fixed inset-x-4 top-14 z-[60] mx-auto flex max-w-sm items-center gap-3 rounded-2xl border border-accent/30 bg-white px-4 py-3 text-xs shadow-lg dark:bg-zinc-900">
      <span className="flex h-8 w-8 shrink-0 animate-pulse items-center justify-center rounded-full bg-accent/10 text-accent">
        <IconDeviceMobile size={18} />
      </span>
      <div className="min-w-0 flex-1 space-y-0.5">
        <p className="font-medium">Waiting for your phone</p>
        <p className="break-words text-zinc-700 dark:text-zinc-200">
          {first.site && <strong>{first.site}: </strong>}{actionLabel(first.action)}{all.length > 1 && `, and ${all.length - 1} more`}
        </p>
        <p className="text-zinc-500">The key of this account is in a signer app, such as Amber. Open it there and approve.</p>
      </div>
      {own.length > 0 && (
        <button type="button" onClick={() => { for (const { stop } of own) stop?.(); }} className="shrink-0 rounded-full px-2.5 py-1 text-zinc-500 transition-colors hover:bg-zinc-100 hover:text-zinc-900 dark:hover:bg-zinc-800 dark:hover:text-zinc-100">Stop</button>
      )}
    </div>
  );
}
