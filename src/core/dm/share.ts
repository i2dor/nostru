import { sha256 } from '@noble/hashes/sha2.js';
import { bytesToHex } from '@noble/hashes/utils.js';
import type { NostrEvent } from 'nostr-tools';
import { MOST_USED, type Line } from '../drafts/share';
import { alone } from '../store/alone';
import { changeDmPeople, dmPeopleKey, DM_PEOPLE_LABEL, getDmPeople, type DmPeople } from '../store/dmPeople';
import { changeDmRooms, DM_ROOMS_LABEL, dmRoomsKey, getDmRooms, type DmRooms } from '../store/dmRooms';
import { changeGroupLinks, getGroupLinks, GROUP_LINKS_LABEL, groupLinksKey, isHeard, type GivenLink, type GroupLinks } from '../store/groupLinks';
import { readSealed } from '../store/sealedStore';
import { changeSharedMessages, getMessageMarks, getSharedMessages, saveMessageMarks } from '../store/sharedMessages';
import { isAhead } from '../time';
import { fitting, join, same, type Mark, type Marks } from '../sync/marks';

// What the user read, archived, pinned, deleted or hid, for how long their messages stay, and their links to groups:
// the same on every computer. Two events of the kind that apps use for data of their own (NIP-78), encrypted by the user
// for the user. One is for the lists, the other for the numbers of deleted messages, which are many.
export const COPY_KIND = 30078;
export const LISTS = 'nostru:messages';
export const GONE = 'nostru:messages-gone';
export const COPIES = [LISTS, GONE];
const ROOM = 38_000;     // letters in one event; encrypted it has to stay under what relays take
const LATE = 4_000_000_000;
const DAY = 24 * 3600;
const KEPT_DAYS = 365;   // so long a relay should keep a copy after its last change
const AGAIN_DAYS = 120;  // after that it is sent again
const FULL = 5000;       // the lists here hold no more, so what is missing in a full one was not taken away by the user

// Each entry has a letter for its list: s since, r read, a archived, l how long messages stay, x deleted, c accepted,
// h hidden, p pinned, g link to a group, n a no to somebody who asked with a link
type Flat = Map<string, unknown>;
const OFF: Record<string, unknown> = { a: 0, l: 0, h: 0, p: 0, g: null }; // the lists from which something can go away again

function flat(rooms: DmRooms, people: DmPeople, links: GroupLinks): Flat {
  const all = (letter: string, marks: Record<string, number>) => Object.entries(marks).map(([id, at]) => [`${letter}:${id}`, at] as const);
  const each = (letter: string, ids: string[]) => ids.map(id => [`${letter}:${id}`, 1] as const);
  return new Map<string, unknown>([
    ['s', rooms.since], ...all('r', rooms.read), ...all('a', rooms.archived), ...all('l', rooms.lasts), ...each('x', rooms.gone),
    ...each('c', people.accepted), ...each('h', people.hidden), ...each('p', people.pinned),
    ...links.links.filter(link => isHeard(link)).map(({ token, rooms: ids, at }) => [`g:${token}`, { rooms: ids, at }] as const), ...each('n', links.no),
  ]);
}

const isOld = (key: string, value: unknown) => key[0] === 'g' && value !== null && !isHeard({ token: '', ...value as Omit<GivenLink, 'token'> });

// What the user did here since the last time. What is from before the first time counts less than what other computers say.
function withNews(before: Marks | null, here: Flat, now: number, absent: string): Marks {
  const marks: Marks = { ...before };
  let first = 1;
  const time = (key: string) => (before ? Math.max(now, (before[key]?.[1] ?? 0) + 1) : key[0] === 'p' ? first++ : 1); // pins stand in their order
  for (const [key, value] of here) {
    const known = before?.[key];
    if (known && same(known[0], value)) continue;
    const when = key === 's' ? LATE - (value as number) : key[0] === 'r' ? value as number : time(key); // the earliest, and the furthest
    if (!known || when > known[1]) marks[key] = [value, when];
  }
  const count = new Map<string, number>(); // of the lists that let go of the oldest
  for (const key of here.keys()) if ('alh'.includes(key[0])) count.set(key[0], (count.get(key[0]) ?? 0) + 1);
  const full = new Set([...count].filter(([, n]) => n >= FULL).map(([letter]) => letter));
  for (const [key, [value]] of Object.entries(before ?? {})) {
    const off = OFF[key[0]];
    if (absent.includes(key[0]) || full.has(key[0])) continue;
    if (off !== undefined && !here.has(key) && !same(value, off) && !isOld(key, value)) marks[key] = [off, time(key)];
  }
  return marks;
}

const tidy = (marks: Marks): Marks => Object.fromEntries(Object.entries(marks).filter(([key, [value]]) => !isOld(key, value)));

// Changes the lists here where others know better. What the user changed in the same moment stays, and goes out the next time.
async function takeOver(pubkey: string, secretHex: string, marks: Marks, was: Flat): Promise<void> {
  const news = Object.entries(marks).filter(([key, [value]]) => !same(was.get(key) ?? OFF[key[0]], value));
  const of = (letters: string) => news.filter(([key]) => letters.includes(key[0]));
  const still = (now: Flat) => ([key]: [string, unknown]) => same(now.get(key), was.get(key));
  const none = { since: 0, read: {}, archived: {}, lasts: {}, gone: [], sort: 'new' as const };
  const nobody = { follows: null, accepted: [], pinned: [], hidden: [] };
  const noLinks = { links: [], no: [] };

  if (of('sralx').length) {
    await changeDmRooms(pubkey, secretHex, before => {
      const after = { ...before, read: { ...before.read }, archived: { ...before.archived }, lasts: { ...before.lasts }, gone: [...before.gone] };
      for (const [key, [value]] of of('sralx').filter(still(flat(before, nobody, noLinks)))) {
        const id = key.slice(2), at = value as number;
        if (key === 's') after.since = at;
        else if (key[0] === 'x') after.gone.push(id);
        else {
          const list = after[({ r: 'read', a: 'archived', l: 'lasts' } as const)[key[0] as 'r' | 'a' | 'l']];
          delete list[id];
          if (at) list[id] = at; // at the end, as the newest
        }
      }
      return after;
    });
  }
  if (of('chp').length) {
    await changeDmPeople(pubkey, secretHex, before => {
      const lists = { c: [...before.accepted], h: [...before.hidden], p: [...before.pinned] };
      for (const [key, [value]] of of('chp').filter(still(flat(none, before, noLinks)))) {
        const letter = key[0] as 'c' | 'h' | 'p', id = key.slice(2);
        lists[letter] = lists[letter].filter(other => other !== id);
        if (value) lists[letter].push(id);
      }
      const when = (id: string) => marks[`p:${id}`]?.[1] ?? Infinity;
      return { ...before, accepted: lists.c, hidden: lists.h, pinned: lists.p.sort((a, b) => when(a) - when(b) || 0) };
    });
  }
  if (of('gn').length) {
    await changeGroupLinks(pubkey, secretHex, before => {
      let { links, no } = before;
      for (const [key, [value]] of of('gn').filter(still(flat(none, nobody, before)))) {
        const id = key.slice(2);
        if (key[0] === 'n') no = [...no, id];
        else links = [...(value ? [{ token: id, ...value as Omit<GivenLink, 'token'> }] : []), ...links.filter(link => link.token !== id)];
      }
      return { links: [...links].sort((a, b) => b.at - a.at), no };
    });
  }
}

// A list that this key does not open looks empty. Nothing may be taken for deleted because of that.
async function listsHere(pubkey: string, secretHex: string): Promise<{ here: Flat; absent: string }> {
  let absent = ''; // the letters of lists that are not there at all: they come back from the others
  for (const [key, label, letters] of [[dmRoomsKey(pubkey), DM_ROOMS_LABEL, 'sralx'], [dmPeopleKey(pubkey), DM_PEOPLE_LABEL, 'chp'], [groupLinksKey(pubkey), GROUP_LINKS_LABEL, 'gn']]) {
    if ((await chrome.storage.local.get(key))[key] === undefined) absent += letters;
    else if (await readSealed(key, secretHex, label) === null) throw new Error('Your lists of messages could not be read.');
  }
  return { absent, here: flat(await getDmRooms(pubkey, secretHex), await getDmPeople(pubkey, secretHex), await getGroupLinks(pubkey, secretHex)) };
}

// --- what lies on the relays ---

const isGone = (key: string) => key[0] === 'x';
const SHORT = 16;

export function copyOf(marks: Marks, d: string): string {
  const part = Object.fromEntries(Object.entries(marks).filter(([key]) => isGone(key) === (d === GONE)));
  if (d === LISTS) return JSON.stringify({ v: 1, marks: fitting(part, ROOM).map(([key, [value, when]]) => [key, value, when]) });
  const byTime = new Map<number, string>(); // those of one moment side by side, to save room
  let last = -1;
  const size = (_: string, [, when]: Mark) => { const more = when === last ? SHORT : SHORT + 18; last = when; return more; };
  for (const [key, [, when]] of fitting(part, ROOM, size)) byTime.set(when, (byTime.get(when) ?? '') + key.slice(2));
  return JSON.stringify({ v: 1, gone: [...byTime].sort(([a], [b]) => a - b) });
}

// How many entries the copies have no room for
export const leftOut = (marks: Marks): number => Object.keys(marks).length - Object.keys({ ...readCopy(copyOf(marks, LISTS), LISTS), ...readCopy(copyOf(marks, GONE), GONE) }).length;

const isTime = (value: unknown): value is number => Number.isSafeInteger(value) && (value as number) >= 0;
const FITS: Record<string, (value: unknown) => boolean> = {
  s: isTime, r: isTime, a: isTime, l: isTime, c: v => v === 1, n: v => v === 1, h: v => v === 0 || v === 1, p: v => v === 0 || v === 1,
  g: v => v === null || (typeof v === 'object' && Array.isArray((v as GivenLink).rooms) && (v as GivenLink).rooms.every(id => typeof id === 'string') && isTime((v as GivenLink).at)),
};

class NewerError extends Error {
  constructor() { super('Another computer of yours has a newer Nostru. Update this one, and it goes on.'); }
}

// A date far ahead inside an entry is as good as now
function today(key: string, value: unknown, now: number): unknown {
  if (key === 's' || key[0] === 'r' || key[0] === 'a') return isAhead(value as number) ? now : value;
  return key[0] === 'g' && isAhead((value as GivenLink | null)?.at) ? { ...value as GivenLink, at: now } : value;
}

// The clock of one computer may be wrong, and what it says from next year would win until then
export const calm = (marks: Marks, now: number, instead = now): Marks => Object.fromEntries(Object.entries(marks).flatMap(([key, [value, when]]): [string, Mark][] => {
  const said = today(key, value, now);
  if (key === 's') return [[key, [said, LATE - (said as number)]]];
  if (key[0] === 'r') return [[key, [said, Math.min(when, said as number)]]];
  return [[key, [said, isAhead(when) ? instead : when]]];
})) as Marks;

const ODD = /^(?:__proto__|constructor|prototype)$/;

export function readCopy(text: string, d: string): Marks {
  const found = JSON.parse(text) as { v?: unknown; marks?: unknown; gone?: unknown } | null;
  if (typeof found?.v === 'number' && found.v > 1) throw new NewerError();
  const list = (value: unknown): unknown[][] => (Array.isArray(value) ? value.filter(Array.isArray) : []);
  if (d === GONE) {
    return Object.fromEntries(list(found?.gone).flatMap(([when, ids]) => (isTime(when) && typeof ids === 'string' ? (ids.match(/[0-9a-f]{16}/g) ?? []).map(id => [`x:${id}`, [1, when]] as const) : [])));
  }
  return Object.fromEntries(list(found?.marks).flatMap(([key, value, when]) =>
    (typeof key === 'string' && (key === 's' || /^[ralchpgn]:./.test(key)) && key.length < 1000 && !ODD.test(key.slice(2)) && isTime(when) && FITS[key[0]](value) ? [[key, [value, when]] as const] : [])));
}

const print = (text: string) => bytesToHex(sha256(new TextEncoder().encode(text))).slice(0, 32);
const why = (e: unknown, otherwise: string) => (e instanceof Error ? e.message : otherwise);

// Brings both sides together. Returns what could not be done, if anything.
export const shareMessages = (pubkey: string, secretHex: string, events: NostrEvent[], line: Line): Promise<string | null> => alone('nostru:shareMessages', async () => {
  const known = await getSharedMessages(pubkey);
  if (!known.on) return null;
  const isOn = async () => (await getSharedMessages(pubkey)).on; // it can be turned off while a phone answers
  const now = Math.floor(Date.now() / 1000);
  const { seen, same: held } = { seen: { ...known.seen }, same: { ...known.same } };
  const at = Object.fromEntries(Object.entries(known.at).map(([d, date]) => [d, isAhead(date) ? 0 : date]));
  const odd = [...known.odd ?? []], wrong: string[] = [];
  const { here, absent } = await listsHere(pubkey, secretHex);
  const stored = await getMessageMarks(pubkey, secretHex);
  const before = stored && calm(stored, now, 1); // it was this one: what the others say counts more
  // Messages that are counted only from a later day on than all computers agreed: the list was lost here and begun again
  const begunAgain = !!before?.s && typeof here.get('s') === 'number' && (here.get('s') as number) > (before.s[0] as number);
  const sane = new Map([...here].map(([key, value]) => [key, today(key, value, now)] as const));
  let marks = withNews(before, sane, now, before ? `${absent}${begunAgain ? 'sralx' : ''}` : '');
  let problem: string | null = null;
  const unread = new Set<string>();

  for (const d of COPIES) {
    const all = events.filter(e => e.kind === COPY_KIND && e.pubkey === pubkey && e.tags.some(t => t[0] === 'd' && t[1] === d)).sort((a, b) => b.created_at - a.created_at || (a.id < b.id ? -1 : 1));
    const [event] = all.filter(e => !isAhead(e.created_at));
    // A copy with a date far ahead would win over all others until then. Its words are taken, and the relays are asked to forget it.
    const ahead = all.filter(e => isAhead(e.created_at) && !odd.includes(e.id));
    for (const one of [...ahead, ...(event && event.id !== seen[d] && event.created_at >= (at[d] ?? 0) ? [event] : [])]) {
      try {
        const copy = calm(readCopy(one.content ? await line.decrypt(one.content) : '{}', d), now);
        marks = join(marks, copy);
        // Without a last day, as an older Nostru sends it, it goes out once more
        held[d] = one.tags.some(t => t[0] === 'expiration') ? print(copyOf(copy, d)) : '';
      } catch (e) {
        // A phone may only be away. With the key here, what does not open is nothing that could be lost.
        if (line.slow || e instanceof NewerError) { unread.add(d); problem = why(e, 'A copy from your relays could not be opened.'); continue; }
        held[d] = '';
      }
      if (one === event) { seen[d] = one.id; at[d] = one.created_at; } else { wrong.push(one.id); held[d] = ''; }
    }
  }
  if (!await isOn()) return null;

  marks = tidy(marks);
  await takeOver(pubkey, secretHex, marks, here); // before they are written down, or the old lists would look like news the next time
  if (!before || !same(stored, marks)) await saveMessageMarks(pubkey, secretHex, marks);

  if (line.wait) { // what was done here a moment ago is not said yet
    if (await isOn()) await changeSharedMessages(pubkey, { seen, at, same: held });
    return problem;
  }

  const used = known.full ?? known.relays;
  const moved = !!used && !!line.relays?.some(url => !used.includes(url)); // other relays have nothing yet
  const left = !!line.relays && !!used?.some(url => !line.relays!.includes(url));
  let relays = [...new Set([...known.relays ?? [], ...line.relays ?? []])].slice(-MOST_USED);
  let full = known.full;
  try {
    if (line.relays) await changeSharedMessages(pubkey, { relays }); // first, in case something stops midway
    if (wrong.length) {
      await line.send({ kind: 5, content: '', tags: [...wrong.map(id => ['e', id]), ['k', String(COPY_KIND)]], created_at: now });
      odd.push(...wrong);
    }
    for (const d of COPIES) {
      const text = copyOf(marks, d), mark = print(text);
      const old = moved || now - (at[d] ?? now) > AGAIN_DAYS * DAY;
      if (unread.has(d) || (mark === held[d] && !old) || (!held[d] && !at[d] && mark === print(copyOf({}, d)))) continue;
      const date = Math.max(now, (at[d] ?? 0) + 1); // or relays keep the old one
      const sealed = await line.encrypt(text);
      if (!await isOn()) return null; // turned off meanwhile
      seen[d] = await line.send({ kind: COPY_KIND, content: sealed, tags: [['d', d], ['expiration', String(date + KEPT_DAYS * DAY)]], created_at: date }) ?? '';
      at[d] = date;
      held[d] = mark;
    }
    full = line.relays;
    if (left && line.forget) { // the copies leave the relays that are no longer used
      const former = relays.filter(url => !line.relays!.includes(url));
      const silent = await line.forget(COPIES.map(d => `${COPY_KIND}:${pubkey}:${d}`), former).catch(() => former);
      relays = relays.filter(url => line.relays!.includes(url) || silent.includes(url));
    }
  } catch (e) {
    problem = why(e, 'Your relays did not take the copy.');
  }
  if (!await isOn()) return null; // also when the account was deleted meanwhile
  await changeSharedMessages(pubkey, { seen, at, same: held, odd: odd.slice(-200), ...(line.relays ? { relays, full } : {}), left: leftOut(marks) });
  return problem;
});

// What is under way ends first, or it would bring them back
export const whenDone = <T>(what: () => Promise<T>): Promise<T> => alone('nostru:shareMessages', what);
