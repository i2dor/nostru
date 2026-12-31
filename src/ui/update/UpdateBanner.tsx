import { IconDownload } from '@tabler/icons-react';
import { openUpdate } from '../../core/openPages';
import { putOff } from '../../core/update/release';
import { isAhead, useRelease } from './hooks';

// Above everything, also when Nostru is locked
export function UpdateBanner() {
  const { release, later } = useRelease();
  if (!release || !isAhead(release) || later === release.version) return null;
  return (
    <div role="status" data-find-ignore className="flex shrink-0 items-center gap-3 border-b border-accent/30 bg-accent/10 px-4 py-2 text-xs">
      <IconDownload size={16} className="shrink-0 text-accent" />
      <p className="min-w-0 flex-1"><strong className="font-medium">Nostru {release.version} is out.</strong>{release.news && <span className="text-zinc-500 dark:text-zinc-400"> {release.news}</span>}</p>
      <button type="button" onClick={() => void openUpdate()} className="shrink-0 rounded-lg bg-accent px-3 py-1.5 font-medium text-white transition-colors hover:bg-accent/90">Update</button>
      <button type="button" onClick={() => void putOff(release.version)} className="shrink-0 text-zinc-500 transition-colors hover:text-zinc-800 dark:hover:text-zinc-200">Later</button>
    </div>
  );
}
