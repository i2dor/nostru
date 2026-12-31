import { useEffect, useMemo, useState } from 'react';
import { takeProfile } from '../../core/feed/profiles';
import { askPopular, rankPeople, whatIs, whoHas, type Typed } from '../../core/search/people';
import { SEARCH_RELAYS } from '../../core/search/searchRelays';
import { getWotCache } from '../../core/store/wot';
import { useBlocks, useCollect, useConfiguredRelays, useMutes } from '../feed/hooks';

const PAUSE_MS = 400; // the servers are asked when the typing rests
const LEAST = 2;
const AUTHORS_AT_ONCE = 500; // many relays drop a longer request
const NOBODY: string[] = [];

export interface PeopleSearch {
  what: Typed;
  people: string[];
  owner: string | null; // who has the address that was typed
  close: ReadonlySet<string>;
  network: ReadonlySet<string>;
  short: boolean; // too short to ask anyone
  looking: boolean;
  silent: boolean; // no server answered
}

// The people behind a name, an address or a code, while it is being typed. Those already known show at once.
export function usePeopleSearch(typed: string, me: string, follows: string[] | null): PeopleSearch {
  const what = useMemo(() => whatIs(typed), [typed]);
  const byName = what.is === 'words' || what.is === 'address';
  const text = byName ? typed.trim().replace(/^@/, '') : '';
  const [asked, setAsked] = useState('');
  useEffect(() => {
    const timer = setTimeout(() => setAsked(text.length >= LEAST ? text : ''), PAUSE_MS);
    return () => clearTimeout(timer);
  }, [text]);
  const asking = asked !== '' && asked === text;

  const [started, setStarted] = useState(false);
  if (!started && typed.trim()) setStarted(true);
  const [network, setNetwork] = useState<ReadonlySet<string>>(new Set());
  useEffect(() => {
    if (!started || !me) return;
    let gone = false;
    void getWotCache(me).then(wot => { if (!gone && wot) setNetwork(new Set(wot.entries)); });
    return () => { gone = true; };
  }, [started, me]);
  const close = useMemo(() => new Set([...(me ? [me] : []), ...(follows ?? [])]), [me, follows]);

  // The names of the people that the user follows, once
  const configured = useConfiguredRelays();
  const known = useMemo(() => {
    if (!started || close.size === 0) return null;
    const all = [...close];
    return Array.from({ length: Math.ceil(all.length / AUTHORS_AT_ONCE) }, (_, i) => ({ kinds: [0], authors: all.slice(i * AUTHORS_AT_ONCE, (i + 1) * AUTHORS_AT_ONCE) }));
  }, [started, close]);
  const friends = useCollect(known, configured, 8000);

  const update = useCollect(asking ? [{ kinds: [0], search: asked, limit: 30 }] : null, asking ? [...SEARCH_RELAYS] : null, 5000);
  const code = what.is === 'code' && what.opens.action === 'open-profile' ? what.opens : null;
  const there = useCollect(code?.relays ? [{ kinds: [0], authors: [code.pubkey] }] : null, code?.relays ?? null, 5000);

  const [version, setVersion] = useState(0); // the profiles are kept outside of React
  useEffect(() => {
    let news = false;
    for (const event of [...(friends?.events ?? []), ...(update?.events ?? []), ...(there?.events ?? [])]) if (event.kind === 0 && takeProfile(event)) news = true;
    if (news) setVersion(v => v + 1);
  }, [friends, update, there]);

  const [popular, setPopular] = useState<{ text: string; people: string[]; answered: boolean } | null>(null);
  useEffect(() => {
    if (!asking) return;
    return askPopular(asked, (people, answered) => setPopular({ text: asked, people, answered }));
  }, [asking, asked]);
  const loved = popular?.text === text ? popular : null;

  const [owner, setOwner] = useState<{ text: string; pubkey: string | null } | null>(null);
  useEffect(() => {
    if (!asking) return;
    const address = whatIs(asked);
    if (address.is !== 'address') return;
    let gone = false;
    void whoHas(address.name, address.domain).then(pubkey => { if (!gone) setOwner({ text: asked, pubkey }); });
    return () => { gone = true; };
  }, [asking, asked]);
  const itsOwner = owner?.text === text && text !== '' ? owner.pubkey : null;

  const [blocks, mutes] = [useBlocks(), useMutes()];
  const people = useMemo(() => {
    if (code) return [code.pubkey];
    if (!byName) return NOBODY;
    const others = [...new Set((update?.events ?? []).map(event => event.pubkey))];
    const ranked = rankPeople(text, { close, network, popular: loved?.people ?? NOBODY, others });
    return [...(itsOwner ? [itsOwner] : []), ...ranked.filter(p => p !== itsOwner)].filter(p => !blocks.has(p) && !mutes.has(p));
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [code, byName, text, close, network, loved, update, version, itsOwner, blocks, mutes]);

  const over = asking && !!update?.done && !!loved;
  return {
    what, people, owner: itsOwner, close, network,
    short: byName && text.length < LEAST,
    looking: byName && text.length >= LEAST && !over,
    silent: over && update.answered === 0 && !loved.answered,
  };
}
