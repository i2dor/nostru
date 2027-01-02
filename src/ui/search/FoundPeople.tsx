import { IconArrowRight, IconCheck, IconExternalLink, IconUsers } from '@tabler/icons-react';
import { useState } from 'react';
import { encodePubkey, truncateNpub } from '../../core/keys';
import { BadgeMark } from '../badges/Badges';
import { MakerMark } from '../components/MakerBadge';
import { useNav } from '../context/NavContext';
import { useProfile } from '../feed/hooks';
import type { PeopleSearch } from './usePeopleSearch';

const FEW = 5;
const PAGE = 30; // each row asks for a profile

export function PersonRow({ pubkey, note, sure }: { pubkey: string; note?: string; sure?: boolean }) {
  const profile = useProfile(pubkey, sure);
  const { push } = useNav();
  const [noPicture, setNoPicture] = useState(false);
  const npub = truncateNpub(encodePubkey(pubkey));
  const address = typeof profile?.nip05 === 'string' ? profile.nip05.replace(/^_@/, '') : '';
  return (
    <button
      type="button"
      onClick={() => push({ view: 'profile', pubkey })}
      className="flex w-full items-center gap-3 px-4 py-2.5 text-left transition-colors hover:bg-zinc-50 dark:hover:bg-zinc-900"
    >
      {profile?.image && !noPicture
        ? <img src={profile.image} alt="" loading="lazy" onError={() => setNoPicture(true)} className="h-10 w-10 shrink-0 rounded-full object-cover" />
        : <span className="h-10 w-10 shrink-0 rounded-full bg-zinc-200 dark:bg-zinc-700" />}
      <span className="min-w-0 flex-1">
        <span className="flex items-center gap-1 text-sm font-medium">
          <span className="truncate">{profile?.displayName || profile?.name || npub}</span> <MakerMark pubkey={pubkey} /> <BadgeMark pubkey={pubkey} />
        </span>
        <span className="block truncate text-xs text-zinc-400">{address || npub}</span>
        {profile?.about && <span className="block truncate text-xs text-zinc-500">{profile.about}</span>}
      </span>
      {note && <span className="flex shrink-0 items-center gap-1 text-xs text-accent"><IconCheck size={13} /> {note}</span>}
    </button>
  );
}

const hint = 'px-4 py-2.5 text-xs text-zinc-400';

// The people that fit what is typed. A few of them above everything else, or all of them.
export function FoundPeople({ search, me, all, onAll }: { search: PeopleSearch; me: string; all: boolean; onAll: () => void }) {
  const { push } = useNav();
  const [length, setLength] = useState(PAGE);
  const { what, people, owner, close, network, short, looking, silent } = search;
  if (what.is === 'nothing' || (what.is === 'topic' && !all)) return null;
  if (what.is === 'topic') return <p className={hint}>Type the name of a person, their address or their npub.</p>;
  if (what.is === 'secret') {
    return (
      <p role="alert" className="px-4 py-3 text-xs text-red-500">
        This is a private key. Nostru did not send it anywhere. Clear the search, and never paste this key where others can read it.
      </p>
    );
  }
  if (what.is === 'half-code') return <p className={hint}>This code is not complete, or it has a mistake in it.</p>;
  if (what.is === 'code' && what.opens.action !== 'open-profile') {
    const { opens } = what;
    return (
      <button type="button" className="flex w-full items-center gap-2 px-4 py-3 text-left text-sm font-medium transition-colors hover:text-accent"
        onClick={() => push(opens.action === 'open-note' ? { view: 'event-ref', eventId: opens.id, author: opens.author, relays: opens.relays } : { view: 'address-ref', kind: opens.kind, pubkey: opens.pubkey, identifier: opens.identifier, relays: opens.relays })}>
        <IconExternalLink size={15} className="shrink-0 text-accent" /> Open what this code points to
      </button>
    );
  }
  const shown = people.slice(0, all ? length : FEW);
  const noteFor = (pubkey: string) => (pubkey === me ? 'You' : pubkey === owner ? 'Has this address' : close.has(pubkey) ? 'You follow' : network.has(pubkey) ? 'In your network' : undefined);
  return (
    <section aria-label="People" className="border-b border-zinc-100 py-1 dark:border-zinc-800">
      <p className="flex items-center gap-2 px-4 pb-0.5 pt-1.5 text-[11px] font-semibold uppercase tracking-wide text-zinc-400">
        People {looking && <span aria-label="Looking for more" className="h-3 w-3 animate-spin rounded-full border border-accent border-t-transparent" />}
      </p>
      {shown.map(pubkey => <PersonRow key={pubkey} pubkey={pubkey} note={noteFor(pubkey)} sure={what.is === 'code'} />)}
      {people.length === 0 && <p className={hint}>{short ? 'Type one more letter.' : looking ? 'Looking for people with this name...' : silent ? 'The search servers did not answer. Try again in a moment.' : 'Nobody found with this name.'}</p>}
      {!all && people.length > FEW && (
        <button type="button" onClick={onAll} className="flex items-center gap-1 px-4 py-2 text-xs text-accent hover:underline">
          <IconUsers size={13} /> Show all people <IconArrowRight size={13} />
        </button>
      )}
      {all && people.length > length && <button type="button" onClick={() => setLength(n => n + PAGE)} className="px-4 py-2 text-xs text-accent hover:underline">Show more</button>}
    </section>
  );
}
