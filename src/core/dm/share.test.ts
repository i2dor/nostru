import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { NostrEvent } from 'nostr-tools';
import type { Line } from '../drafts/share';
import { acceptPeople, changeDmPeople, getDmPeople, hideRoom, pinRoom, showHiddenRooms } from '../store/dmPeople';
import { archiveRoom, beginCounting, dmRoomsKey, forgetMessages, getDmRooms, readRoom, setLasts } from '../store/dmRooms';
import { getGroupLinks, giveLink, sayNo, stopLinks } from '../store/groupLinks';
import { changeSharedMessages, getSharedMessages } from '../store/sharedMessages';
import { fitting, join, type Marks } from '../sync/marks';
import { COPIES, copyOf, GONE, leftOut, LISTS, readCopy, shareMessages } from './share';
import type { TalkMessage } from './types';

const ME = 'a'.repeat(64), KEY = '1'.repeat(64), BOB = 'b'.repeat(64), EVE = 'e'.repeat(64);
type Store = Record<string, unknown>;
const pc: Record<'a' | 'b' | 'c', Store> = { a: {}, b: {}, c: {} };
let store: Store, relay: NostrEvent[], clock = 1_800_000_000, count = 0;

const line: Line = {
  encrypt: async text => `sealed:${text}`,
  decrypt: async text => { if (!text.startsWith('sealed:')) throw new Error('The phone did not answer.'); return text.slice(7); },
  send: async event => {
    const d = event.tags[0][1], old = relay.find(e => e.tags[0][1] === d), id = String(++count).padStart(64, '0');
    if (!old || old.created_at < event.created_at) relay = [...relay.filter(e => e !== old), { ...event, pubkey: ME, sig: '', id }];
    return id;
  },
};

beforeEach(() => {
  pc.a = {}; pc.b = {}; pc.c = {}; store = pc.a; relay = []; clock += 1_000_000;
  vi.spyOn(Date, 'now').mockImplementation(() => clock * 1000);
  const copy = (x: unknown) => JSON.parse(JSON.stringify(x)) as unknown;
  const area = {
    get: async (k: string | string[]) => Object.fromEntries([k].flat().filter(x => x in store).map(x => [x, copy(store[x])])),
    set: async (o: object) => { Object.assign(store, copy(o)); },
    remove: async (k: string) => { delete store[k]; },
  };
  vi.stubGlobal('navigator', { locks: { request: (_n: string, what: () => Promise<unknown>) => what() } });
  vi.stubGlobal('chrome', { storage: { local: area, session: area } });
});

const at = async <T>(who: keyof typeof pc, what: () => Promise<T>): Promise<T> => { store = pc[who]; clock += 10; return what(); };
const sync = (from = line) => { clock += 10; return shareMessages(ME, KEY, relay, from); };
const turnOn = async () => { await beginCounting(ME, KEY); await changeSharedMessages(ME, { on: true }); };
const all = async () => { const { sort: _, ...rooms } = await getDmRooms(ME, KEY); return { rooms, people: await getDmPeople(ME, KEY), links: await getGroupLinks(ME, KEY) }; };
const room = (person: string, last: number) => ({ ids: [person], messages: [{ timestamp: last }] as TalkMessage[], lastMessage: null });
const begin = async () => { await at('a', async () => { await turnOn(); await sync(); }); await at('b', async () => { await turnOn(); await sync(); }); await at('a', sync); };
const settle = async () => { for (const who of ['a', 'b', 'a', 'b'] as const) await at(who, sync); };
const sorted = (x: unknown) => JSON.stringify(x, (_, v: unknown) => (Array.isArray(v) ? v : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).sort()) : v));
const alike = async () => expect(sorted(await at('a', all))).toBe(sorted(await at('b', all)));

describe('the same messages on all computers', () => {
  it('sends nothing before it is turned on', async () => {
    await readRoom(ME, KEY, [BOB], clock + 5);
    await sync();
    expect(relay).toEqual([]);
  });

  it('brings over all that the user did, and then is quiet', async () => {
    await begin();
    await at('a', async () => {
      await readRoom(ME, KEY, [BOB], clock + 5);
      await archiveRoom(ME, KEY, room(EVE, 77), true);
      await setLasts(ME, KEY, [BOB], 3600);
      await forgetMessages(ME, KEY, ['12'.repeat(32), '34'.repeat(32)]);
      await pinRoom(ME, KEY, [BOB], true);
      await acceptPeople(ME, KEY, [EVE]);
      await hideRoom(ME, KEY, [`g:${'c'.repeat(32)}`]);
      await giveLink(ME, KEY, [`${BOB},${EVE}`]);
      await sayNo(ME, KEY, 'd'.repeat(64));
      await sync();
    });
    expect(JSON.stringify(relay.map(e => e.tags))).not.toContain(BOB);
    await at('b', sync);
    await alike();
    const { rooms, people, links } = await at('b', all);
    expect(rooms).toMatchObject({ archived: { [EVE.slice(0, 16)]: 77 }, lasts: { [BOB.slice(0, 16)]: 3600 }, gone: ['12'.repeat(8), '34'.repeat(8)] });
    expect(people).toMatchObject({ pinned: [BOB], accepted: [EVE.slice(0, 16)] });
    expect(links.links).toHaveLength(1);
    const sent = count;
    await settle();
    expect(count).toBe(sent);
  });

  it('takes things away again, and the last word counts', async () => {
    await begin();
    await at('a', async () => { await archiveRoom(ME, KEY, room(EVE, 77), true); await pinRoom(ME, KEY, [BOB], true); await giveLink(ME, KEY, ['g']); await hideRoom(ME, KEY, [EVE]); await sync(); });
    await at('b', async () => { await sync(); await archiveRoom(ME, KEY, room(EVE, 77), false); await pinRoom(ME, KEY, [BOB], false); await stopLinks(ME, KEY, ['g']); await showHiddenRooms(ME, KEY); await sync(); });
    await at('a', sync);
    await alike();
    expect(await at('a', all)).toMatchObject({ rooms: { archived: {} }, people: { pinned: [], hidden: [] }, links: { links: [] } });
    await at('a', async () => { await pinRoom(ME, KEY, [BOB], true); await sync(); });
    await settle();
    expect((await at('b', all)).people.pinned).toEqual([BOB]);
  });

  it('puts together what both did at the same time', async () => {
    await begin();
    const old = relay;
    await at('a', async () => { await pinRoom(ME, KEY, [BOB], true); await readRoom(ME, KEY, [BOB], clock + 50); await sync(); });
    relay = old; // b does not know of it, and writes over it
    await at('b', async () => { await pinRoom(ME, KEY, [EVE], true); await readRoom(ME, KEY, [BOB], clock + 99); await sync(); });
    await settle();
    await alike();
    expect((await at('a', all)).people.pinned).toEqual([BOB, EVE]);
  });

  it('keeps the earliest beginning, so that nothing unread is passed over', async () => {
    await begin();
    expect((await at('b', all)).rooms.since).toBe((await at('a', all)).rooms.since);
  });

  it('lets a new computer learn, and not overrule', async () => {
    await begin();
    await at('a', async () => { await archiveRoom(ME, KEY, room(EVE, 77), true); await sync(); await archiveRoom(ME, KEY, room(EVE, 77), false); await sync(); });
    await at('c', async () => { await archiveRoom(ME, KEY, room(EVE, 77), true); await pinRoom(ME, KEY, [EVE], true); await pinRoom(ME, KEY, [BOB], true); await turnOn(); await sync(); });
    expect((await at('c', all)).rooms.archived).toEqual({});
    await at('a', sync);
    expect((await at('a', all)).people.pinned).toEqual([EVE, BOB]);
  });

  it('takes nothing for deleted when a list cannot be read', async () => {
    await begin();
    await at('a', async () => { await archiveRoom(ME, KEY, room(EVE, 77), true); await sync(); });
    const before = JSON.stringify(relay);
    await at('a', async () => { store[dmRoomsKey(ME)] = 'broken'; });
    await expect(at('a', sync)).rejects.toThrow('could not be read');
    expect(JSON.stringify(relay)).toBe(before);
  });

  it('gets a list back that is gone from this computer, and takes nothing away elsewhere', async () => {
    await begin();
    await at('a', async () => { await archiveRoom(ME, KEY, room(EVE, 77), true); await pinRoom(ME, KEY, [BOB], true); await giveLink(ME, KEY, [BOB]); await sync(); });
    await at('b', sync);
    await at('a', async () => { for (const key of Object.keys(store)) if (/dmRooms|dmPeople|groupLinks/.test(key)) delete store[key]; await sync(); });
    await settle();
    await alike();
    const { rooms, people, links } = await at('b', all);
    expect([rooms.archived[EVE.slice(0, 16)], people.pinned, links.links.length]).toEqual([77, [BOB], 1]);
  });

  it('is not held up by a clock that runs a year ahead', async () => {
    await begin();
    const right = clock;
    clock += 365 * 24 * 3600;
    await at('b', async () => { await pinRoom(ME, KEY, [BOB], true); await sync(); });
    clock = right;
    const wrong = relay.find(e => e.created_at > right + 1000)!.id, asked: string[][] = [];
    const real: Line = { ...line, send: async event => {
      if (event.kind === 5) { asked.push(...event.tags); relay = relay.filter(e => !event.tags.some(t => t[1] === e.id)); return; }
      return line.send(event);
    } };
    await at('a', () => sync(real));
    expect(asked[0]).toEqual(['e', wrong]);
    expect(Math.max(...relay.map(e => e.created_at))).toBeLessThan(right + 1000);
    expect((await at('a', all)).people.pinned).toEqual([BOB]);
    await at('a', async () => { await pinRoom(ME, KEY, [BOB], false); await sync(real); });
    await at('b', () => sync(real));
    expect((await at('b', all)).people.pinned).toEqual([]);
    await at('a', () => sync(real));
    expect(asked).toHaveLength(2); // once
  });

  it('writes nothing over what a newer Nostru wrote, and says what has no room', async () => {
    await begin();
    relay = relay.map(e => ({ ...e, id: '9'.repeat(64), created_at: e.created_at + 1, content: 'sealed:{"v":2}' }));
    const kept = relay;
    await at('a', async () => { await pinRoom(ME, KEY, [BOB], true); expect(await sync()).toContain('newer Nostru'); });
    expect(relay.filter(e => e.tags[0][1] === LISTS)).toEqual(kept.filter(e => e.tags[0][1] === LISTS));
    const many: Marks = Object.fromEntries(Array.from({ length: 3000 }, (_, i) => [`x:${String(i).padStart(16, '0')}`, [1, 1000 + i]]));
    expect(leftOut(many)).toBeGreaterThan(1000);
    expect(leftOut({ 'x:00': [1, 1], 'p:a': [1, 1] })).toBeLessThan(2);
  });

  it('gets the list of conversations back also when a new one was begun here meanwhile', async () => {
    await begin();
    await at('a', async () => { await archiveRoom(ME, KEY, room(BOB, clock), true); await sync(); });
    await at('b', sync);
    clock += 100;
    await at('b', async () => { delete store[dmRoomsKey(ME)]; await beginCounting(ME, KEY); await sync(); });
    await settle(); await alike();
    expect(Object.keys((await at('a', () => getDmRooms(ME, KEY))).archived)).toEqual([BOB.slice(0, 16)]);
  });

  it('lets a pin go also when there are very many', async () => {
    await begin();
    await at('a', async () => {
      await changeDmPeople(ME, KEY, before => ({ ...before, pinned: Array.from({ length: 5001 }, (_, i) => i.toString(16).padStart(64, '0')) }));
      await sync(); await pinRoom(ME, KEY, ['0'.repeat(64)], false); await sync(); await sync();
      expect((await getDmPeople(ME, KEY)).pinned).toHaveLength(5000);
    });
  });

  it('brings back to today what a wrong clock wrote into the lists', async () => {
    await begin();
    const year = 365 * 24 * 3600;
    await at('b', async () => { await readRoom(ME, KEY, [BOB], clock + year); await archiveRoom(ME, KEY, room(EVE, clock + year), true); await sync(); });
    for (const who of ['a', 'b'] as const) {
      await at(who, sync);
      const rooms = await at(who, () => getDmRooms(ME, KEY));
      expect(Math.max(...Object.values(rooms.read), ...Object.values(rooms.archived))).toBeLessThanOrEqual(clock);
    }
    await settle(); await alike();
  });

  it('gives a copy of an older Nostru a last day, once', async () => {
    await begin();
    await at('a', async () => { await pinRoom(ME, KEY, [BOB], true); await sync(); });
    relay = relay.map(e => ({ ...e, tags: e.tags.filter(t => t[0] !== 'expiration'), created_at: e.created_at + 5, id: 'f'.repeat(63) + e.tags[0][1].length % 10 }));
    clock += 10;
    await at('b', sync);
    expect(relay.every(e => e.tags.some(t => t[0] === 'expiration'))).toBe(true);
    const sent = count;
    await settle();
    expect(count).toBe(sent);
  });

  it('takes news while something of this computer still waits, and says nothing yet', async () => {
    await begin();
    await at('a', async () => { await pinRoom(ME, KEY, [BOB], true); await sync(); });
    const sent = count;
    await at('b', async () => { await hideRoom(ME, KEY, [EVE]); await sync({ ...line, wait: true }); });
    expect((await at('b', () => getDmPeople(ME, KEY))).pinned).toEqual([BOB]);
    expect(count).toBe(sent);
    await at('b', sync); await at('a', sync);
    expect((await at('a', () => getDmPeople(ME, KEY))).hidden).toEqual([EVE.slice(0, 16)]);
  });

  it('has the copies deleted on relays that are no longer used', async () => {
    const asked: string[][] = [];
    const over = (relays: string[]): Line => ({ ...line, relays, forget: async (_, former) => { asked.push(former); return []; } });
    await at('a', async () => { await turnOn(); await pinRoom(ME, KEY, [BOB], true); await sync(over(['wss://a'])); await sync(over(['wss://mine'])); await sync(over(['wss://mine'])); });
    expect(asked).toEqual([['wss://a']]);
    expect((await getSharedMessages(ME)).relays).toEqual(['wss://mine']);
  });

  it('sends nothing any more once it is turned off while the phone answers', async () => {
    await turnOn();
    await pinRoom(ME, KEY, [BOB], true);
    await sync({ ...line, encrypt: async text => { await changeSharedMessages(ME, { on: false }); return line.encrypt(text); } });
    expect(relay).toEqual([]);
  });

  it('writes nothing over a copy that the phone has not opened', async () => {
    await begin();
    const closed: Line = { ...line, slow: true, decrypt: async () => { throw new Error('The phone did not answer.'); } };
    await at('b', async () => { await pinRoom(ME, KEY, [EVE], true); await sync(); });
    const before = JSON.stringify(relay);
    await at('a', async () => { await pinRoom(ME, KEY, [BOB], true); expect(await sync(closed)).toBe('The phone did not answer.'); });
    expect(JSON.stringify(relay)).toBe(before);
    await settle();
    await alike();
  });

  it('is not led back by an old copy, and starts again after it was turned off', async () => {
    await begin();
    const old = relay;
    await at('a', async () => { await pinRoom(ME, KEY, [BOB], true); await sync(); });
    relay = old;
    await at('a', sync);
    expect((await at('a', all)).people.pinned).toEqual([BOB]);
    await at('a', async () => { await changeSharedMessages(ME, { on: false, seen: {}, at: {}, same: {} }); await pinRoom(ME, KEY, [EVE], true); relay = []; await changeSharedMessages(ME, { on: true }); await sync(); });
    await at('b', sync);
    await alike();
    expect((await at('a', () => getSharedMessages(ME))).on).toBe(true);
  });
});

describe('the copies', () => {
  it('leave out the oldest when there is no room, the same everywhere', () => {
    const many = (from: number): Marks => Object.fromEntries(Array.from({ length: 6000 }, (_, i) => [`x:${(from + i).toString(16).padStart(16, '0')}`, [1, 1000 + from + i]]));
    const text = copyOf(many(0), GONE);
    expect(text.length).toBeLessThan(48_000);
    expect(readCopy(text, GONE)).toHaveProperty(`x:${(5999).toString(16).padStart(16, '0')}`);
    expect(copyOf(join(many(0), many(3000)), GONE)).toBe(copyOf(join(many(3000), many(0)), GONE));
    expect(copyOf(readCopy(text, GONE), GONE)).toBe(text); // whoever reads it has nothing to add
    const rooms: Marks = Object.fromEntries(Array.from({ length: 3000 }, (_, i) => [`r:${i.toString(16).padStart(16, '0')}`, [1000 + i, 1000 + i]]));
    expect(copyOf(rooms, LISTS).length).toBeLessThan(60_000);
    expect(copyOf(readCopy(copyOf(rooms, LISTS), LISTS), LISTS)).toBe(copyOf(rooms, LISTS));
  });

  it('are read with care', () => {
    for (const d of COPIES) for (const bad of ['null', '[]', '{}', '{"marks":5,"gone":[3,[1]]}']) expect(readCopy(bad, d)).toEqual({});
    expect(readCopy('{"marks":[["q:x",1,2],["r:x","1",2],["p:x",1,-2],["g:x",{"rooms":[1],"at":2},2],["__proto__",1,2],["p:y",1,2]]}', LISTS)).toEqual({ 'p:y': [1, 2] });
  });

  it('fitting chooses by time, then by name', () => {
    expect(fitting({ b: [1, 5], a: [1, 5], c: [1, 9] }, 2, () => 1).map(([key]) => key)).toEqual(['a', 'c']);
  });
});
