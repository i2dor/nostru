import type { NDKEvent } from '@nostr-dev-kit/ndk';
import { shortAddress } from '../../core/pages/address';
import { readWebmark } from '../../core/pages/webmarks';
import { Label } from '../components/parts';

// The body of one in a feed or a thread
export function WebmarkBody({ event }: { event: NDKEvent }) {
  const mark = readWebmark(event);
  if (!mark) return <p className="text-sm text-zinc-500">A bookmark without the address of a web page.</p>;
  return (
    <div className="space-y-1">
      <a href={mark.address} target="_blank" rel="noopener noreferrer" title={mark.address} onClick={e => e.stopPropagation()}
        className="block rounded-md border border-zinc-200 px-3 py-2 hover:border-zinc-300 dark:border-zinc-700 dark:hover:border-zinc-600">
        <span className="block break-words text-sm font-semibold text-accent line-clamp-2">{mark.title || shortAddress(mark.address)}</span>
        <span className="block truncate text-xs text-zinc-500 dark:text-zinc-400">{shortAddress(mark.address)}</span>
      </a>
      {mark.about && <p className="whitespace-pre-line break-words text-sm leading-relaxed">{mark.about}</p>}
      {mark.topics.length > 0 && <p className="flex flex-wrap gap-1">{mark.topics.map(topic => <Label key={topic}>{topic}</Label>)}</p>}
    </div>
  );
}
