import { useState } from 'react';
import { useNDK } from '../../core/ndk';
import { encodePubkey, truncateNpub } from '../../core/keys';
import { BADGES, badgeById, badgesOf, namesIn, nextNumber, pictureOf, type Badge } from '../../core/badges/badges';
import { giveBadge } from '../../core/badges/give';
import { badgeRelays, badgesNow, loadBadges } from '../../core/badges/store';
import { whoIs } from '../../core/badges/who';
import { useConfiguredRelays, useProfile } from '../feed/hooks';

interface Found { word: string; pubkey?: string; problem?: string }

const AT_ONCE = 8;

async function lookUp(words: string[], badge: Badge): Promise<Found[]> {
  const out: Found[] = [];
  for (let i = 0; i < words.length; i += AT_ONCE) {
    out.push(...await Promise.all(words.slice(i, i + AT_ONCE).map(async (word): Promise<Found> => {
      try { return { word, pubkey: await whoIs(word) }; } catch (err) { return { word, problem: err instanceof Error ? err.message : 'not found' }; }
    })));
  }
  const seen = new Set<string>();
  return out.map(found => {
    if (!found.pubkey) return found;
    if (seen.has(found.pubkey)) return { word: found.word, problem: 'twice in the list' };
    seen.add(found.pubkey);
    if (badge.only && badge.only !== found.pubkey) return { word: found.word, problem: 'it is only for the account of Nostru' };
    return badgesOf(badgesNow(), found.pubkey).some(held => held.badge.id === badge.id) ? { word: found.word, problem: 'has it already' } : found;
  });
}

function Line({ found, number }: { found: Found; number: number | null }) {
  const profile = useProfile(found.pubkey ?? '');
  return (
    <li className="flex items-center gap-2 py-1 text-sm">
      {number !== null && found.pubkey && <span className="w-10 shrink-0 text-right font-mono text-xs text-zinc-400">#{number}</span>}
      <span className="min-w-0 flex-1 truncate">{found.word}{found.pubkey && <span className="text-xs text-zinc-400"> {profile?.displayName ?? profile?.name ?? ''} {truncateNpub(encodePubkey(found.pubkey))}</span>}</span>
      {found.problem && <span className="shrink-0 text-xs text-amber-600 dark:text-amber-400">{found.problem}</span>}
    </li>
  );
}

// Only the account that makes Nostru gets here. An award cannot be changed later, so the whole list is shown first.
export function GiveBadges() {
  const { ndk } = useNDK();
  const relays = useConfiguredRelays();
  const [badge, setBadge] = useState<Badge>(badgeById('last-block-2026')!);
  const [text, setText] = useState('');
  const [found, setFound] = useState<Found[] | null>(null);
  const [first, setFirst] = useState<number | null>(null);
  const [busy, setBusy] = useState<'' | 'look' | 'give'>('');
  const [error, setError] = useState('');
  const [done, setDone] = useState('');
  const people = (found ?? []).flatMap(one => (one.pubkey ? [one.pubkey] : []));
  const left = badge.numbers ? (first === null ? 0 : badge.numbers[1] - first + 1) : Infinity;

  const again = () => { setFound(null); setError(''); setDone(''); };
  const check = async () => {
    if (!ndk || !relays || busy) return;
    again();
    setBusy('look');
    try {
      // The numbers go on from the last award, so the relays have to say what was given
      if (!await loadBadges(ndk, relays, true)) { setError('No relay answered, so Nostru cannot know which badges were given already. Try again in a moment.'); return; }
      const list = await lookUp(namesIn(text), badge);
      setFirst(nextNumber(badgesNow(), badge));
      setFound(list);
    } finally { setBusy(''); }
  };
  const give = async () => {
    if (!ndk || !relays || busy || people.length === 0 || people.length > left) return;
    setBusy('give');
    setError('');
    try {
      const missing = await giveBadge(ndk, badgeRelays(relays), badge, people, first);
      setText('');
      setFound(null);
      setDone(`${badge.name}: given to ${people.length} ${people.length === 1 ? 'person' : 'people'}. ${missing.length === 0 ? 'All relays have it.' : `Not yet at ${missing.map(url => new URL(url).hostname).join(', ')}: Nostru tries again by itself.`}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not give the badge');
    } finally { setBusy(''); }
  };

  let place = 0;
  return (
    <div className="h-full space-y-4 overflow-y-auto px-4 py-4">
      <div className="flex flex-wrap gap-2">
        {BADGES.map(one => (
          <button key={one.id} type="button" aria-pressed={one.id === badge.id} disabled={busy !== ''} onClick={() => { setBadge(one); again(); }}
            className={`flex w-24 flex-col items-center gap-1 rounded-xl border p-2 text-xs ${one.id === badge.id ? 'border-accent bg-accent/5' : 'border-zinc-200 dark:border-zinc-800'}`}>
            <img src={pictureOf(one.id)} width={56} height={56} alt="" /> {one.name}
          </button>
        ))}
      </div>
      <p className="text-xs text-zinc-500">{badge.about}{badge.numbers && ` Numbers ${badge.numbers[0]} to ${badge.numbers[1]}, in the order of the list.`}</p>
      <label className="block text-xs text-zinc-500">
        Who gets it: names at nostru.net, name@domain or npub, one to a line
        <textarea value={text} rows={6} disabled={busy !== ''} onChange={e => { setText(e.target.value); again(); }} placeholder={'mara\nion@example.com\nnpub1...'}
          className="mt-1 w-full resize-y rounded border border-zinc-200 bg-transparent px-2 py-1.5 font-mono text-sm focus:outline-none focus:ring-1 focus:ring-accent dark:border-zinc-700" />
      </label>
      {!found && <button type="button" disabled={busy !== '' || !text.trim()} onClick={() => void check()} className="rounded-full bg-accent px-4 py-1.5 text-xs font-medium text-white disabled:opacity-50">{busy === 'look' ? 'Looking them up...' : 'Check the list'}</button>}
      {found && (
        <div className="space-y-3">
          <ul className="divide-y divide-zinc-100 dark:divide-zinc-800">
            {found.map(one => <Line key={one.word} found={one} number={badge.numbers && first !== null && one.pubkey ? first + place++ : null} />)}
          </ul>
          {people.length > left && <p className="text-xs text-red-500">{left === 0 ? 'All numbers of this badge are taken.' : `Only ${left} numbers are left. Take ${people.length - left} names out of the list.`}</p>}
          <p className="text-xs text-zinc-500">A badge is public, and its number stays as it is. You sign twice: what the badge is, and who gets it.</p>
          <button type="button" disabled={busy !== '' || people.length === 0 || people.length > left} onClick={() => void give()} className="rounded-full bg-accent px-4 py-1.5 text-xs font-medium text-white disabled:opacity-50">
            {busy === 'give' ? 'One moment...' : `Give ${badge.name} to ${people.length} ${people.length === 1 ? 'person' : 'people'}`}
          </button>
        </div>
      )}
      {error && <p role="alert" className="text-xs text-red-500">{error}</p>}
      {done && <p role="status" className="text-xs text-green-600 dark:text-green-400">{done}</p>}
    </div>
  );
}
