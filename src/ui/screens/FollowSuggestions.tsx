import { useEffect, useRef, useState } from 'react';
import { IconCheck, IconPlus, IconRefresh } from '@tabler/icons-react';
import { useNDK } from '../../core/ndk';
import { collect } from '../../core/events/collect';
import { followAll } from '../../core/events/follows';
import { runListAction } from '../../core/events/listAction';
import { MAKER, RECOMMENDED, choosePeople, pickRandom, type Person } from '../../core/feed/popular';
import { useListActionConfirm } from '../context/ListActionContext';
import { clearNoFollowsYet, hasNoFollowsYet } from '../../core/store/newAccount';
import { useConfiguredRelays, usePopular } from '../feed/hooks';

const Picture = 'img';
const SAMPLE = 40;
const SHOWN = 10;
const ACTIVE_DAYS = 14;

export function PersonRow({ person, note, picked, onToggle }: { person: Person; note?: string; picked: boolean; onToggle: () => void }) {
  const [noPicture, setNoPicture] = useState(false);
  return (
    <button
      type="button"
      onClick={onToggle}
      aria-pressed={picked}
      className={`flex w-full items-center gap-3 rounded-lg border px-3 py-2.5 text-left transition-colors ${
        picked ? 'border-accent bg-accent/5' : 'border-zinc-200 dark:border-zinc-800 hover:bg-zinc-50 dark:hover:bg-zinc-900'
      }`}
    >
      <span className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-full bg-accent/10 text-xs font-medium text-accent dark:text-accent-light">
        {person.picture && !noPicture
          ? <Picture src={person.picture} alt="" loading="lazy" className="h-full w-full object-cover" onError={() => setNoPicture(true)} />
          : person.name.slice(0, 2).toUpperCase()}
      </span>
      <span className="min-w-0 flex-1">
        <span className="flex items-center gap-2">
          <span className="truncate text-sm font-medium">{person.name}</span>
          {note && <span className="shrink-0 rounded-full bg-accent/10 px-2 py-0.5 text-[10px] text-accent dark:text-accent-light">{note}</span>}
        </span>
        {person.about && <span className="line-clamp-2 break-words text-xs text-zinc-500">{person.about}</span>}
      </span>
      <span className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full ${picked ? 'bg-accent text-white' : 'border border-zinc-300 dark:border-zinc-600 text-zinc-400'}`}>
        {picked ? <IconCheck size={14} /> : <IconPlus size={14} />}
      </span>
    </button>
  );
}

// Follows several people in one go. onDone runs only when the list was published.
export function useFollowMany(pubkey: string, isNew = false) {
  const { ndk } = useNDK();
  const confirm = useListActionConfirm();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const followMany = async (targets: string[], onDone: () => void) => {
    if (!ndk) return;
    setBusy(true);
    setError('');
    let failed = false;
    await runListAction({
      // a new account cannot have a list yet, so there is nothing to lose
      publish: async force => {
        const fresh = await hasNoFollowsYet(pubkey);
        await followAll(ndk, targets, { force: force || isNew || fresh, isNew: fresh });
        await clearNoFollowsYet(pubkey);
      },
      confirm,
      revert: () => { failed = true; },
      onError: setError,
    });
    setBusy(false);
    if (!failed) onDone();
  };
  return { followMany, busy, error };
}

export function FollowSuggestions({ pubkey, isNew, onDone }: { pubkey: string; isNew: boolean; onDone: () => void }) {
  const { ndk } = useNDK();
  const relayUrls = useConfiguredRelays();
  const popular = usePopular(true);
  const [round, setRound] = useState(0);
  const [people, setPeople] = useState<Person[] | null>(null);
  const [maker, setMaker] = useState<Person>({ pubkey: MAKER, name: 'Nostru', about: '' });
  const [picked, setPicked] = useState<Map<string, Person>>(new Map());
  const { followMany, busy, error } = useFollowMany(pubkey, isNew);
  const seen = useRef(new Set<string>());

  useEffect(() => {
    if (!ndk || !popular || !relayUrls?.length) return;
    setPeople(null);
    const special = round === 0 ? RECOMMENDED : [];
    const usable = popular.filter(pk => pk !== pubkey && pk !== MAKER && !special.includes(pk));
    const fresh = usable.filter(pk => !seen.current.has(pk));
    const asked = [...special, ...pickRandom(fresh.length >= SHOWN ? fresh : usable, SAMPLE)];
    const since = Math.floor(Date.now() / 1000) - ACTIVE_DAYS * 24 * 3600;
    return collect(ndk, [
      { kinds: [0], authors: [MAKER, ...asked] },
      { kinds: [1], authors: asked, since, limit: 300 },
    ], relayUrls, 5000, update => {
      if (!update.done) return;
      setMaker(old => choosePeople(update.events, [MAKER], 1)[0] ?? old);
      const always = choosePeople(update.events, special, special.length);
      const others = choosePeople(update.events, asked.filter(pk => !special.includes(pk)), SHOWN - always.length);
      for (const p of [...always, ...others]) seen.current.add(p.pubkey);
      setPeople(pickRandom([...always, ...others], SHOWN));
    });
  }, [ndk, popular, relayUrls, round, pubkey]);

  const toggle = (person: Person) => setPicked(old => {
    const next = new Map(old);
    if (!next.delete(person.pubkey)) next.set(person.pubkey, person);
    return next;
  });

  const follow = () => followMany(Array.from(picked.keys()), onDone);

  const listed = people ?? [];
  const kept = Array.from(picked.values()).filter(p => p.pubkey !== MAKER && !listed.some(q => q.pubkey === p.pubkey));

  return (
    <div className="flex h-full flex-col">
      <div className="flex-1 space-y-3 overflow-y-auto px-4 py-4">
        <div>
          <h1 className="text-base font-medium">Who do you want to follow?</h1>
          <p className="mt-1 text-xs leading-relaxed text-zinc-500">
            Your feed shows what these people post. Pick a few to start with. You can unfollow anyone later.
          </p>
        </div>
        <div className="space-y-2">
          <PersonRow person={maker} note="Maker of Nostru" picked={picked.has(MAKER)} onToggle={() => toggle(maker)} />
          {[...kept, ...listed].map(p => (
            <PersonRow key={p.pubkey} person={p} picked={picked.has(p.pubkey)} onToggle={() => toggle(p)} />
          ))}
          {people === null && (
            <p className="flex items-center justify-center gap-2 py-6 text-xs text-zinc-400">
              <span className="h-4 w-4 animate-spin rounded-full border-2 border-accent border-t-transparent" />
              Looking for people...
            </p>
          )}
          {people?.length === 0 && <p className="py-4 text-center text-xs text-zinc-500">The relays did not answer. Try again in a moment.</p>}
        </div>
        {people !== null && (
          <button type="button" onClick={() => setRound(r => r + 1)} className="flex items-center gap-1.5 text-xs text-accent hover:underline">
            <IconRefresh size={13} /> {people.length === 0 ? 'Try again' : 'Show other people'}
          </button>
        )}
      </div>
      <div className="shrink-0 space-y-2 border-t border-zinc-100 dark:border-zinc-800 px-4 py-3">
        {error && <p className="text-xs text-red-500">{error}</p>}
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => void follow()}
            disabled={busy || picked.size === 0}
            className="flex-1 rounded-lg bg-accent py-2.5 text-sm font-medium text-white transition-colors hover:bg-accent/90 disabled:opacity-50"
          >
            {busy ? 'Saving...' : picked.size === 0 ? 'Pick someone' : `Follow ${picked.size}`}
          </button>
          <button type="button" onClick={onDone} disabled={busy} className="px-3 py-2.5 text-sm text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-200">
            Skip
          </button>
        </div>
      </div>
    </div>
  );
}
