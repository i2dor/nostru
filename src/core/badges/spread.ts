import { verifyEvent, type NostrEvent } from 'nostr-tools';
import { newId, talk } from '../events/talk';
import { MAKER } from '../feed/maker';
import { AWARD_KIND, BADGES, DEFINITION_KIND, readAward } from './badges';

// A relay can refuse an event or be away for a moment, and whoever asks only that one would never see the badge. So the
// maker's Nostru keeps what it signed, and brings each relay what it lacks.
const KEY = 'nostru:badgeEvents';
const WAIT_MS = 10_000;

const ours = (event: NostrEvent) => event.pubkey === MAKER && (
  (event.kind === AWARD_KIND && readAward(event) !== null)
  || (event.kind === DEFINITION_KIND && BADGES.some(({ id }) => event.tags.some(tag => tag[0] === 'd' && tag[1] === id))));
const nameOf = (event: NostrEvent) => event.tags.find(tag => tag[0] === 'd')?.[1] ?? '';

// What should be everywhere: every award that was not taken back, and the newest description of each badge
export function wanted(events: NostrEvent[]): NostrEvent[] {
  const gone = new Set(events.filter(event => event.kind === 5 && event.pubkey === MAKER).flatMap(event => event.tags.filter(tag => tag[0] === 'e').map(tag => tag[1])));
  const out = new Map<string, NostrEvent>();
  for (const event of events) {
    if (!ours(event) || gone.has(event.id)) continue;
    const key = event.kind === AWARD_KIND ? event.id : nameOf(event);
    const before = out.get(key);
    if (!before || event.created_at > before.created_at) out.set(key, event);
  }
  return Array.from(out.values()).sort((a, b) => a.created_at - b.created_at);
}

export function lacking(want: NostrEvent[], has: NostrEvent[]): NostrEvent[] {
  const ids = new Set(has.map(event => event.id));
  return want.filter(event => !ids.has(event.id));
}

const kept = async () => {
  const found = (await chrome.storage.local.get(KEY))[KEY];
  return Array.isArray(found) ? found as NostrEvent[] : [];
};

// null when the relay did not answer
function heldAt(url: string): Promise<NostrEvent[] | null> {
  const id = newId();
  const found: NostrEvent[] = [];
  let whole = false;
  return new Promise(resolve => {
    talk(url, [['REQ', id, { kinds: [AWARD_KIND, DEFINITION_KIND, 5], authors: [MAKER] }]], WAIT_MS, (type, subId, what) => {
      if (subId !== id) return false;
      if (type === 'EVENT') {
        const event = what as NostrEvent;
        if (event.pubkey === MAKER && verifyEvent(event)) found.push(event);
      }
      whole = type === 'EOSE';
      return whole || type === 'CLOSED';
    }, () => resolve(whole ? found : null));
  });
}

// True when the relay took the awards. A description that it refuses is an older one than it has.
export function sendTo(url: string, events: NostrEvent[]): Promise<boolean> {
  const open = new Set(events.map(event => event.id));
  const need = new Set(events.filter(event => event.kind === AWARD_KIND).map(event => event.id));
  return new Promise(resolve => {
    talk(url, events.map(event => ['EVENT', event]), WAIT_MS, (type, id, what) => {
      if (type !== 'OK') return false;
      open.delete(id);
      if (what === true) need.delete(id);
      return open.size === 0;
    }, () => resolve(need.size === 0));
  });
}

// New events of the maker, to all these relays. Returns those that took them.
export async function sendEverywhere(relays: string[], events: NostrEvent[]): Promise<string[]> {
  const took = await Promise.all(relays.map(url => sendTo(url, events)));
  const where = relays.filter((_, i) => took[i]);
  if (where.length > 0) await chrome.storage.local.set({ [KEY]: wanted([...await kept(), ...events]) });
  return where;
}

export async function fillRelays(relays: string[]): Promise<void> {
  const held = await Promise.all(relays.map(heldAt));
  const want = wanted([...await kept(), ...held.flatMap(events => events ?? [])]);
  await chrome.storage.local.set({ [KEY]: want });
  await Promise.all(relays.map((url, i) => {
    const events = held[i] ? lacking(want, held[i]!) : [];
    return events.length > 0 ? sendTo(url, events) : true;
  }));
}
