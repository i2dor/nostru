import { useEffect, useState } from 'react';
import { IconRosetteDiscountCheckFilled, IconUserSearch } from '@tabler/icons-react';
import { encodePubkey, truncateNpub } from '../../core/keys';
import { shortAddress } from '../../core/pages/address';
import { authorOfSite, authorsOnPage, namesSite, type PageAuthor as Found } from '../../core/pages/author';
import { useNav } from '../context/NavContext';
import { useNip05, useProfile } from '../feed/hooks';
import { useFollowing } from '../feed/useFollowing';
import type { OpenPage } from './hooks';

const siteOf = (address: string) => shortAddress(new URL(address).origin);

function whereFound(found: Found, address: string): string {
  if (found.in === 'said') return 'The page names this account as its author.';
  if (found.in === 'address') return 'The address of the page belongs to this account.';
  if (found.in === 'site') return `${siteOf(address)} names this account as its own.`;
  return 'The only Nostr account that the page mentions. It may be somebody else\'s.';
}

function Person({ me, found, address }: { me: string; found: Found; address: string }) {
  const { push } = useNav();
  const { pubkey } = found;
  const profile = useProfile(pubkey);
  const checked = useNip05(profile?.nip05 ?? undefined, pubkey);
  const { isFollowing, busy, uncertain, error, toggle, retry } = useFollowing(me, pubkey);
  const [noPicture, setNoPicture] = useState(false);
  const name = profile?.displayName ?? profile?.name ?? truncateNpub(encodePubkey(pubkey));
  const picture = profile?.picture ?? profile?.image;
  const open = () => push({ view: 'profile', pubkey });
  return (
    <div className="flex items-start gap-3">
      <button type="button" onClick={open} aria-label="View profile" className="shrink-0">
        {picture && !noPicture
          ? <img src={picture} alt="" onError={() => setNoPicture(true)} className="w-9 h-9 rounded-full object-cover" />
          : <span className="w-9 h-9 rounded-full flex items-center justify-center text-xs font-medium text-white" style={{ backgroundColor: `hsl(${parseInt(pubkey.slice(0, 4), 16) % 360} 60% 45%)` }}>{name.slice(0, 2).toUpperCase()}</span>}
      </button>
      <div className="flex-1 min-w-0">
        <button type="button" onClick={open} className="flex items-center gap-1 max-w-full text-sm font-medium hover:underline">
          <span className="truncate">{name}</span>
          {checked && <IconRosetteDiscountCheckFilled size={14} className="text-accent shrink-0" aria-label="NIP-05 verified" />}
        </button>
        <p className="text-xs text-zinc-400 leading-relaxed">
          {whereFound(found, address)}
          {namesSite({ website: profile?.website, nip05: profile?.nip05 }, checked === true, address) && ' Their profile names this site too.'}
        </p>
        {error && <p role="alert" className="text-xs text-red-500">{error}</p>}
      </div>
      {pubkey === me ? <span className="text-xs text-zinc-400 pt-1.5">You</span> : uncertain ? (
        <button type="button" onClick={retry} className="shrink-0 pt-1.5 text-xs text-accent hover:underline">Look again</button>
      ) : (
        <button type="button" onClick={() => void toggle()} disabled={busy || isFollowing === null}
          className={`shrink-0 px-3 py-1 text-xs font-medium rounded-full border transition-colors disabled:opacity-50 ${
            isFollowing ? 'border-zinc-300 dark:border-zinc-600 text-zinc-500 hover:border-red-400 hover:text-red-500' : 'bg-accent border-accent text-white hover:bg-accent/90'}`}>
          {isFollowing ? 'Following' : 'Follow'}
        </button>
      )}
    </div>
  );
}

// Who made the page. Looking at the page itself tells nobody anything; the profile comes from the relays, and the
// account of the website from the website, so both wait for a click. For another page it starts anew: give it the
// address as its key.
export function PageAuthor({ me, page }: { me: string; page: OpenPage }) {
  const { address, tabId, title } = page;
  const [found, setFound] = useState<Found[]>([]);
  const [shown, setShown] = useState(false);
  const [state, setState] = useState<'ready' | 'asking' | 'nobody'>('ready');

  // Again when the title comes: many pages are filled in after they open
  useEffect(() => {
    if (tabId === undefined) return;
    let gone = false;
    const look = () => { void authorsOnPage(tabId, address).then(people => { if (!gone && people.length) setFound(people); }); };
    look();
    const later = setTimeout(look, 2000);
    return () => { gone = true; clearTimeout(later); };
  }, [address, tabId, title]);

  const ask = async () => {
    if (found.length) { setShown(true); return; }
    setState('asking');
    const site = await authorOfSite(address);
    if (site) { setFound([site]); setShown(true); }
    setState(site ? 'ready' : 'nobody');
  };

  if (shown && found.length) {
    return <div className="mt-3 space-y-3">{found.map(person => <Person key={person.pubkey} me={me} found={person} address={address} />)}</div>;
  }
  return (
    <p className="mt-2 text-xs text-zinc-400">
      {state === 'nobody' ? 'Neither the page nor its site names a Nostr account.' : (
        <button type="button" onClick={() => void ask()} disabled={state === 'asking'}
          className={`inline-flex items-center gap-1 hover:underline disabled:opacity-60 ${found.length ? 'text-accent font-medium' : 'hover:text-accent'}`}>
          <IconUserSearch size={13} />
          {state === 'asking' ? 'Looking...' : found.length ? 'This page has a Nostr account. See who it is' : 'Look for the author on Nostr'}
        </button>
      )}
    </p>
  );
}
