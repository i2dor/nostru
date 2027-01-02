import { useMemo, useState } from 'react';
import type { NDKEvent } from '@nostr-dev-kit/ndk';
import { IconEyeOff, IconSearch, IconShieldOff } from '@tabler/icons-react';
import { useNDK } from '../../core/ndk';
import { runListAction } from '../../core/events/listAction';
import { publishMuteList } from '../../core/events/lists';
import { encodePubkey, truncateNpub } from '../../core/keys';
import { pictureAddress } from '../../core/feed/cleanProfile';
import { calledOrKeyed, namesOf } from '../../core/people/names';
import { removeBlock } from '../../core/store/blocks';
import { addMute, removeMute } from '../../core/store/mutes';
import { OpenItems } from '../components/OpenItems';
import { useListActionConfirm } from '../context/ListActionContext';
import { useNav } from '../context/NavContext';
import { useBlocks, useCollect, useConfiguredRelays, useMutes } from '../feed/hooks';

const PAGE = 50;
const AUTHORS_AT_ONCE = 500; // many relays drop a longer request

function pictureIn(event: NDKEvent | undefined): string | undefined {
  try {
    const { picture } = JSON.parse(event?.content ?? '') as { picture?: unknown };
    return (typeof picture === 'string' && pictureAddress(picture)) || undefined;
  } catch {
    return undefined;
  }
}

function Row({ name, picture, onOpen, action, onAction, icon: Icon }: {
  name: string; picture?: string; onOpen: () => void; action: string; onAction: () => void; icon: React.ElementType;
}) {
  const [noPicture, setNoPicture] = useState(false);
  return (
    <li className="flex items-center gap-2 py-1.5">
      <button type="button" onClick={onOpen} className="flex min-w-0 flex-1 items-center gap-2 text-left hover:underline">
        {picture && !noPicture
          ? <img src={picture} alt="" loading="lazy" onError={() => setNoPicture(true)} className="h-7 w-7 shrink-0 rounded-full object-cover" />
          : <span className="h-7 w-7 shrink-0 rounded-full bg-zinc-200 dark:bg-zinc-700" />}
        <span className="truncate text-sm">{name}</span>
      </button>
      <button type="button" onClick={onAction} className="flex shrink-0 items-center gap-1 text-xs text-zinc-400 transition-colors hover:text-red-500"><Icon size={13} /> {action}</button>
    </li>
  );
}

// Whom the user blocked or muted. Their profiles are asked for together, so that the search finds names in a long list.
export function PeopleListScreen({ pubkey, list, onProfile }: { pubkey: string; list: 'blocked' | 'muted'; onProfile: () => void }) {
  const { ndk } = useNDK();
  const { push } = useNav();
  const confirm = useListActionConfirm();
  const configured = useConfiguredRelays();
  const [blocks, mutes] = [useBlocks(), useMutes()];
  const set = list === 'blocked' ? blocks : mutes;
  const people = useMemo(() => Array.from(set).reverse(), [set]); // the last one first
  const [first, setFirst] = useState<string[]>([]); // who is taken out later is no reason to ask again
  if (first.length === 0 && people.length > 0) setFirst(people);
  const [words, setWords] = useState('');
  const [length, setLength] = useState(PAGE);
  const [error, setError] = useState('');

  const filters = [];
  for (let i = 0; i < first.length; i += AUTHORS_AT_ONCE) filters.push({ kinds: [0], authors: first.slice(i, i + AUTHORS_AT_ONCE) });
  const update = useCollect(filters.length ? filters : null, configured, 8000);
  const [profiles, names] = useMemo(() => {
    const newest = new Map<string, NDKEvent>();
    for (const event of update?.events ?? []) if ((event.created_at ?? 0) >= (newest.get(event.pubkey)?.created_at ?? 0)) newest.set(event.pubkey, event);
    return [newest, namesOf(Array.from(newest.values()))];
  }, [update]);

  const found = useMemo(() => calledOrKeyed(words, people, names, encodePubkey), [words, people, names]);

  const takeOut = async (who: string) => {
    setError('');
    if (list === 'blocked') { await removeBlock(pubkey, who); return; }
    await removeMute(pubkey, who);
    if (ndk) await runListAction({
      publish: force => publishMuteList(ndk, 'remove', who, force ? { force } : undefined),
      confirm,
      revert: () => { void addMute(pubkey, who); },
      onError: setError,
    });
  };

  return (
    <div className="h-full overflow-y-auto px-4 py-4">
      {list === 'muted' && people.length > 0 && <OpenItems pubkey={pubkey} list="mutes" />}
      {people.length === 0 ? (
        <p className="py-10 text-center text-sm text-zinc-400">{list === 'blocked' ? 'You blocked nobody.' : 'You muted nobody.'}</p>
      ) : (
        <>
          <label className="mb-2 flex items-center gap-2 rounded-lg bg-zinc-100 px-3 py-2 dark:bg-zinc-800">
            <IconSearch size={14} className="shrink-0 text-zinc-400" />
            <input value={words} onChange={e => { setWords(e.target.value); setLength(PAGE); }} placeholder={`Search ${people.length.toLocaleString()} by name or npub`}
              aria-label="Search by name or npub" className="min-w-0 flex-1 bg-transparent text-sm focus:outline-none placeholder:text-zinc-400" />
          </label>
          {error && <p role="alert" className="py-1 text-xs text-red-500">{error}</p>}
          <ul>
            {found.slice(0, length).map(who => (
              <Row key={who} name={names.get(who)?.[0] ?? truncateNpub(encodePubkey(who))} picture={pictureIn(profiles.get(who))}
                onOpen={() => { onProfile(); push({ view: 'profile', pubkey: who }); }}
                action={list === 'blocked' ? 'Unblock' : 'Unmute'} icon={list === 'blocked' ? IconShieldOff : IconEyeOff} onAction={() => void takeOut(who)} />
            ))}
          </ul>
          {found.length === 0 && <p className="py-6 text-center text-sm text-zinc-400">{update?.done ? 'Nobody here has that name.' : 'Looking up their names...'}</p>}
          {found.length > length && (
            <button type="button" onClick={() => setLength(n => n + PAGE)} className="py-3 text-xs text-accent hover:underline">Show more ({(found.length - length).toLocaleString()} left)</button>
          )}
        </>
      )}
    </div>
  );
}
