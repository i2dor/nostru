import { useState } from 'react';
import { IconMessages } from '@tabler/icons-react';
import { ALL_SITES, askAccess } from '../../core/access';
import { setPageComments } from '../../core/store/settings';

// What comments on web pages are, with the button that turns them on. Until then Nostru has no access to any website.
export function TurnOn({ onDone, onLater }: { onDone?: () => void; onLater?: () => void }) {
  const [refused, setRefused] = useState(false);
  const turnOn = async () => {
    setRefused(false);
    if (!await askAccess(ALL_SITES)) { setRefused(true); return; }
    await setPageComments(true);
    onDone?.();
  };
  return (
    <section aria-label="Comment on any web page" className="mx-4 my-3 shrink-0 space-y-2 rounded-xl border border-accent/40 bg-accent/5 px-3.5 py-3 text-xs">
      <h2 className="flex items-center gap-2 text-sm font-medium"><IconMessages size={16} className="shrink-0 text-accent" /> Comment on any web page</h2>
      <p>Open an article, a video or a shop next to Nostru, read what people say about it and write your own comment.</p>
      <p className="text-zinc-500 dark:text-zinc-400">Chrome asks you for access to websites first. Nostru compares the address of the page on your computer, and relays learn it only for pages whose comments you open.</p>
      {refused && <p role="alert" className="text-amber-600 dark:text-amber-400">Without access to websites this stays off.</p>}
      <div className="flex gap-2">
        <button type="button" onClick={() => void turnOn()} className="rounded-lg bg-accent px-3 py-1.5 font-medium text-white transition-colors hover:bg-accent/90">Turn it on</button>
        {onLater && <button type="button" onClick={onLater} className="px-2 py-1.5 text-zinc-500 transition-colors hover:text-zinc-800 dark:hover:text-zinc-200">Not now</button>}
      </div>
    </section>
  );
}
