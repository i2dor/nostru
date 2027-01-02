import { NDKEvent } from '@nostr-dev-kit/ndk';
import { verifyEvent, type NostrEvent } from 'nostr-tools';
import { newId, talk } from '../events/talk';
import { knownProfile, seenPeople, takeProfile } from '../feed/profiles';
import { plain } from '../people/names';
import { isPublicHost } from '../relays/safe';
import { parseQuery, type ParseResult } from './parseQuery';

// Search relays find a name, but they know nothing about who is known: "jack" brings hundreds of empty accounts.
// Primal counts followers, so its answer puts the person that most people mean first. It speaks its own language.
export const PEOPLE_SERVER = 'wss://cache2.primal.net/v1';
const SCORES_KIND = 10000108;
const WAIT_MS = 5000;
const MOST = 30;

const SECRET = /(?:nsec1|ncryptsec1|nostrupay1|spscan1|spspend1)[02-9ac-hj-np-z]{6,}/i;
const CODE = /^(?:nostr:)?(?:npub|nprofile|note|nevent|naddr)1/i;
const ADDRESS = /^@?([a-z0-9._-]+)@((?:[a-z0-9-]+\.)+[a-z]{2,})$/i;

export type Typed =
  | { is: 'nothing' }
  | { is: 'secret' } // must not leave this computer
  | { is: 'code'; opens: NonNullable<ParseResult> }
  | { is: 'half-code' } // cut short, or with a mistake
  | { is: 'address'; name: string; domain: string }
  | { is: 'topic' } // a hashtag or a link
  | { is: 'words' };

export function whatIs(typed: string): Typed {
  const text = typed.trim();
  if (!text) return { is: 'nothing' };
  if (SECRET.test(text)) return { is: 'secret' };
  const opens = parseQuery(text);
  if (opens) return { is: 'code', opens };
  if (CODE.test(text)) return { is: 'half-code' };
  const address = ADDRESS.exec(text);
  if (address) return { is: 'address', name: address[1].toLowerCase(), domain: address[2].toLowerCase() };
  if (text.startsWith('#') || text.includes('://')) return { is: 'topic' };
  return { is: 'words' };
}

const namesFor = (pubkey: string): string[] => {
  const profile = knownProfile(pubkey);
  return [profile?.name, profile?.displayName, profile?.nip05].filter((n): n is string => typeof n === 'string' && n.trim() !== '');
};

// 0: this is the name. 1: it begins so. 2: one of its words does. 3: somewhere inside. null: not in the name.
export function fit(text: string, names: string[]): number | null {
  const wanted = plain(text).replace(/^@/, '');
  if (!wanted) return null;
  let best: number | null = null;
  for (const name of names.map(plain)) {
    const at = name.indexOf(wanted);
    if (at < 0) continue;
    const how = name === wanted || name.startsWith(`${wanted}@`) ? 0 : at === 0 ? 1
      : name.split(/[^\p{L}\p{N}]+/u).some(word => word.startsWith(wanted)) ? 2 : 3;
    if (best === null || how < best) best = how;
  }
  return best;
}

export interface Around {
  close: ReadonlySet<string>; // the user, and whom they follow
  network: ReadonlySet<string>;
  popular: string[]; // by followers, the most first
  others: string[]; // what the search relays found
}

// Those the user follows come first, then their network, then the ones that many follow, then everyone else.
// So somebody who took the name of a friend stands under the friend.
export function rankPeople(text: string, { close, network, popular, others }: Around, namesOf = namesFor, seen = seenPeople()): string[] {
  const place = new Map(popular.map((pubkey, i) => [pubkey, i]));
  const found: { pubkey: string; key: number[] }[] = [];
  for (const pubkey of new Set([...close, ...popular, ...others, ...seen])) {
    const how = fit(text, namesOf(pubkey));
    const popularAt = place.get(pubkey) ?? MOST;
    const asked = popularAt < MOST || others.includes(pubkey);
    if (how === null && !asked) continue;
    if (how === 3 && !asked && plain(text).length < 3) continue;
    const circle = close.has(pubkey) ? 0 : network.has(pubkey) ? 1 : popularAt < MOST ? 2 : 3;
    found.push({ pubkey, key: [how === null ? 2 : how === 3 ? 1 : 0, circle, how ?? 4, popularAt] });
  }
  return found
    .sort((a, b) => { for (let i = 0; i < a.key.length; i++) if (a.key[i] !== b.key[i]) return a.key[i] - b.key[i]; return 0; })
    .map(({ pubkey }) => pubkey);
}

// Whom many people follow under this name. Their profiles are signed by themselves, so the server can't make one up.
export function askPopular(text: string, onEnd: (people: string[], answered: boolean) => void): () => void {
  const id = newId();
  const people: string[] = [];
  let scores: Record<string, unknown> = {};
  return talk(PEOPLE_SERVER, [['REQ', id, { cache: ['user_search', { query: text, limit: MOST }] }]], WAIT_MS, (type, subId, what) => {
    if (subId !== id) return false;
    if (type === 'EVENT') {
      const event = what as NostrEvent;
      if (event.kind === SCORES_KIND) scores = JSON.parse(event.content) as Record<string, unknown>;
      else if (event.kind === 0 && !people.includes(event.pubkey) && verifyEvent(event)) {
        takeProfile(new NDKEvent(undefined, event));
        people.push(event.pubkey);
      }
    }
    return type === 'EOSE' || type === 'CLOSED' || type === 'NOTICE';
  }, answered => {
    const scoreOf = (pubkey: string) => (typeof scores[pubkey] === 'number' ? scores[pubkey] as number : 0);
    onEnd(people.map((pubkey, i) => ({ pubkey, i })).sort((a, b) => scoreOf(b.pubkey) - scoreOf(a.pubkey) || a.i - b.i).map(p => p.pubkey), answered);
  });
}

// Whose address this is, by the word of the domain itself. null: nobody, or no answer.
export async function whoHas(name: string, domain: string): Promise<string | null> {
  if (!isPublicHost(domain)) return null;
  try {
    const answer = await fetch(`https://${domain}/.well-known/nostr.json?name=${encodeURIComponent(name)}`, { redirect: 'error', credentials: 'omit', signal: AbortSignal.timeout(WAIT_MS) });
    if (!answer.ok) return null;
    const { names } = await answer.json() as { names?: Record<string, unknown> };
    const pubkey = names?.[name];
    return typeof pubkey === 'string' && /^[0-9a-f]{64}$/i.test(pubkey) ? pubkey.toLowerCase() : null;
  } catch {
    return null;
  }
}
