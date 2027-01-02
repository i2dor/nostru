import { verifyEvent, type NostrEvent } from 'nostr-tools';
import { listen } from '../dm/socket';
import { getBlocks } from '../store/blocks';
import { getMutes } from '../store/mutes';
import { getPageCache, getPeople, savePageCache, savePageCounts } from './cache';
import { countByPage, isPageComment } from './comments';
import { HIGHLIGHT_KIND } from './highlights';

const FRESH_MS = 10 * 60_000;
const DAY = 24 * 3600;
const BACK_DAYS = 90;
const OVERLAP = 3600; // relays get some comments late
const WAIT_MS = 8000;
const MAX_RELAYS = 5;
const MAX_PEOPLE = 1000;
const LIMIT = 500;
const MORE_TIMES = 3; // relays give only so many at once, and someone without a network has only these
const FULL = 100; // with fewer than this, there are no more

function ask(url: string, filter: Record<string, unknown>): Promise<{ events: NostrEvent[]; answered: boolean }> {
  return new Promise(resolve => {
    const events: NostrEvent[] = [];
    let stop = () => {};
    const finish = (answered: boolean) => {
      clearTimeout(timer);
      stop();
      resolve({ events, answered });
    };
    const timer = setTimeout(() => finish(false), WAIT_MS);
    stop = listen(url, filter, null, { onEvent: event => { events.push(event); }, onStored: () => finish(true), onGone: () => finish(false) });
  });
}

// The older ones too, as long as the relay has more
async function askOn(url: string, filter: Record<string, unknown>, times: number): Promise<{ events: NostrEvent[]; answered: boolean }> {
  const first = await ask(url, filter);
  const events = [...first.events];
  let last = first;
  for (let i = 0; i < times && last.answered && last.events.length >= FULL; i++) {
    const until = Math.min(...last.events.map(event => event.created_at)) - 1;
    last = await ask(url, { ...filter, until });
    events.push(...last.events);
  }
  return { events, answered: first.answered };
}

const running = new Map<string, Promise<void>>();

// Gets the new comments and highlights on web pages, on any page. Which pages the user visits is never part of the question: the
// comparison is made on the device.
export function refreshPages(pubkey: string, relays: string[], freshMs = FRESH_MS): Promise<void> {
  const now = running.get(pubkey) ?? refresh(pubkey, relays, freshMs).finally(() => { running.delete(pubkey); });
  running.set(pubkey, now);
  return now;
}

async function refresh(pubkey: string, relays: string[], freshMs: number): Promise<void> {
  const before = await getPageCache(pubkey);
  const now = Date.now();
  if (before && now - before.at < freshMs) return;

  const people = await getPeople(pubkey);
  const since = Math.floor((before ? before.at / 1000 - OVERLAP : now / 1000 - BACK_DAYS * DAY));
  const all = [{ kinds: [1111, 1244], '#K': ['web'], since, limit: LIMIT }, { kinds: [HIGHLIGHT_KIND], since, limit: LIMIT }];
  // At first also those of the user's network alone, in case there are more comments than a relay gives at once
  const questions = before ? all : [...all, ...all.map(filter => ({ ...filter, authors: people.slice(0, MAX_PEOPLE) }))];
  const urls = [...new Set(relays)].slice(0, MAX_RELAYS);
  const answers = await Promise.all(urls.flatMap(url => questions.map(question => askOn(url, question, before || question.kinds[0] === HIGHLIGHT_KIND ? 0 : MORE_TIMES))));

  const events = new Map((before?.events ?? []).map(event => [event.id, event]));
  for (const event of answers.flatMap(answer => answer.events)) {
    if (!events.has(event.id) && isPageComment(event) && verifyEvent(event)) events.set(event.id, JSON.parse(JSON.stringify(event)) as NostrEvent);
  }
  const answered = answers.some(answer => answer.answered);
  // With no answer at all the next look starts from the same place
  await savePageCache(pubkey, { at: answered ? now : before?.at ?? 0, events: [...events.values()] }, new Set(people));
  await recount(pubkey);
}

export async function recount(pubkey: string): Promise<void> {
  const [cache, people] = await Promise.all([getPageCache(pubkey), visiblePeople(pubkey)]);
  const events = cache?.events ?? [];
  await savePageCounts(pubkey, countByPage(events, people), countByPage(events.filter(event => event.kind === HIGHLIGHT_KIND), people));
}

export async function visiblePeople(pubkey: string): Promise<Set<string>> {
  const [near, blocks, mutes] = await Promise.all([getPeople(pubkey), getBlocks(pubkey), getMutes(pubkey)]);
  const people = new Set(near);
  for (const hidden of [...blocks, ...mutes]) people.delete(hidden);
  return people;
}

// Adds what was just found or written, without a new question to the relays
export async function keepOnPages(pubkey: string, more: NostrEvent[]): Promise<void> {
  const [cache, people] = await Promise.all([getPageCache(pubkey), getPeople(pubkey)]);
  const byId = new Map([...(cache?.events ?? []), ...more.filter(event => isPageComment(event))].map(event => [event.id, event]));
  await savePageCache(pubkey, { at: cache?.at ?? 0, events: [...byId.values()] }, new Set(people));
  await recount(pubkey);
}
