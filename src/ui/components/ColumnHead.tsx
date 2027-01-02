import { IconArrowLeft, IconPin, IconPinnedFilled, IconX } from '@tabler/icons-react';
import { useProfile } from '../feed/hooks';
import { roomId } from '../../core/dm/rooms';
import { truncateNpub, encodePubkey } from '../../core/keys';
import type { Pushed } from '../context/NavContext';
import type { Entry } from '../context/way';

const WAY_BACK = 2; // earlier ones named in the head; the arrow goes further

// A short name for what is open. {name} is where the person stands.
export function nameOf(state: Pushed, me: string): { text: string; who?: string } {
  const tag = (name: string) => ('event' in state ? state.event?.tags.find(t => t[0] === name)?.[1]?.trim() : '') || '';
  switch (state.view) {
    case 'thread': return { text: 'Post by {name}', who: state.event.pubkey };
    case 'profile': return { text: '{name}', who: state.pubkey };
    case 'conversation': {
      if (roomId(state.people) === me) return { text: 'Notes to yourself' };
      const others = state.people.filter(p => p !== me);
      return others.length === 1 ? { text: 'Messages with {name}', who: others[0] } : { text: state.subject || 'Group' };
    }
    case 'write-to': return { text: state.addTo ? 'Add people' : 'New message' };
    case 'search': return { text: state.query || 'Search' };
    case 'event-ref': case 'address-ref': return { text: 'Post' };
    case 'live': return { text: tag('title') || 'Live' };
    case 'go-live': return { text: 'Go live' };
    case 'give-badges': return { text: 'Give badges' };
    case 'tell-release': return { text: 'Tell the users' };
    case 'pay-targets': return { text: 'Ways to pay you' };
    case 'support': return { text: 'Help Nostru grow' };
    case 'bookmarks': return { text: 'Saved' };
    case 'follow-list': return { text: state.title };
    case 'followers': return { text: 'Followers' };
    case 'article': return { text: tag('title') || 'Article' };
    case 'write-article': return { text: state.event || state.draft?.of ? 'Change the article' : 'New article' };
    case 'pack': return { text: state.pack.title };
    case 'service-feed': return { text: state.service.name };
    case 'popular': return { text: 'Popular' };
    case 'lucky': return { text: 'I am lucky' };
    case 'drafts': return { text: 'Drafts' };
    case 'page': return { text: 'The open web page' };
  }
}

function Name({ state, me }: { state: Pushed; me: string }) {
  const { text, who = '' } = nameOf(state, me);
  const profile = useProfile(who);
  const name = who && (profile?.displayName || profile?.name || truncateNpub(encodePubkey(who), 4));
  return <>{text.replace('{name}', () => name)}</>;
}

const ICON = 'shrink-0 rounded p-1 text-zinc-400 transition-colors hover:text-zinc-700 dark:hover:text-zinc-200';

// On top of the right column: how the user came here, and what can be done with the column
export function ColumnHead({ entry, opened, kept, me, onBack, onGoTo, onKeep, onClose }: {
  entry: Entry<Pushed>;
  opened: Entry<Pushed>[]; // all of them, the shown one last; not used for a kept one
  kept: boolean;
  me: string;
  onBack: () => void;
  onGoTo: (id: number) => void;
  onKeep: () => void;
  onClose: () => void;
}) {
  const before = kept ? [] : opened.slice(0, -1);
  return (
    <header data-find-ignore className="flex shrink-0 items-center gap-1 border-b border-zinc-100 px-3 py-2 dark:border-zinc-800">
      {before.length > 0 && <button type="button" onClick={onBack} aria-label="Back" title="Back" className={ICON}><IconArrowLeft size={16} /></button>}
      <nav aria-label="How you came here" className="flex min-w-0 flex-1 items-center gap-1 text-xs">
        {before.slice(-WAY_BACK).map(e => (
          <span key={e.id} className="flex min-w-0 shrink items-center gap-1 text-zinc-400">
            <button type="button" onClick={() => onGoTo(e.id)} className="max-w-[8rem] truncate transition-colors hover:text-accent hover:underline"><Name state={e.state} me={me} /></button>
            <span aria-hidden>›</span>
          </span>
        ))}
        <span aria-current="page" className="min-w-0 flex-1 truncate font-medium"><Name state={entry.state} me={me} /></span>
      </nav>
      <button type="button" onClick={onKeep} aria-pressed={kept} title={kept ? 'Kept open. Click to let it go' : 'Keep open: the rest opens at the left'} aria-label="Keep open"
        className={`${ICON} ${kept ? 'text-accent hover:text-accent dark:hover:text-accent' : ''}`}>
        {kept ? <IconPinnedFilled size={16} /> : <IconPin size={16} />}
      </button>
      <button type="button" onClick={onClose} title="Close this column" aria-label="Close this column" className={ICON}><IconX size={16} /></button>
    </header>
  );
}
