import type { NDKEvent } from '@nostr-dev-kit/ndk';
import { IconBlockquote, IconX } from '@tabler/icons-react';
import { encodePubkey, truncateNpub } from '../../core/keys';
import { useProfile } from '../feed/hooks';
import { MakerMark } from './MakerBadge';
import { BadgeMark } from '../badges/Badges';
import { QuotedBody } from './NoteCard';

// The post that the new one is about, as readers will see it under the text
export function QuotedPost({ event, onRemove, removeLabel = 'Do not quote it' }: { event: NDKEvent; onRemove: () => void; removeLabel?: string }) {
  const profile = useProfile(event.pubkey);
  return (
    <div className="rounded-xl border border-zinc-200 dark:border-zinc-700 px-3 py-2 text-sm space-y-1">
      <div className="flex items-center gap-1.5 text-xs text-zinc-500 dark:text-zinc-400">
        <IconBlockquote size={12} className="shrink-0" />
        <span className="truncate font-medium">{profile?.displayName ?? profile?.name ?? truncateNpub(encodePubkey(event.pubkey))}</span>
        <MakerMark pubkey={event.pubkey} size={12} />
        <BadgeMark pubkey={event.pubkey} size={14} />
        <button type="button" onClick={onRemove} aria-label={removeLabel} title={removeLabel} className="ml-auto shrink-0 text-zinc-400 hover:text-red-500 transition-colors">
          <IconX size={13} />
        </button>
      </div>
      {/* Only to look at: a link pressed here would leave the note that is being written */}
      <div className="max-h-40 overflow-hidden pointer-events-none [--tall:7rem] [&_[data-offer]]:hidden">
        <QuotedBody event={event} />
      </div>
    </div>
  );
}
