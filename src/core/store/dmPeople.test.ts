import { beforeEach, describe, expect, it, vi } from 'vitest';
import { acceptPeople, getDmPeople, hideRoom, isHidden, isRoomWelcome, isTrusted, isWelcome, keepFollows, pinRoom, showHiddenRooms } from './dmPeople';
import { moveSealed } from './reseal';

const store: Record<string, unknown> = {};
const set = vi.fn(async (o: object) => { Object.assign(store, o); });
beforeEach(() => {
  for (const k of Object.keys(store)) delete store[k];
  set.mockClear();
  let last: Promise<unknown> = Promise.resolve();
  vi.stubGlobal('navigator', { locks: { request: (_: string, work: () => Promise<unknown>) => (last = last.then(work)) } });
  vi.stubGlobal('chrome', { storage: { local: { get: async (k: string | string[]) => Object.fromEntries([k].flat().filter(x => x in store).map(x => [x, store[x]])), set } } });
});

const ME = 'a'.repeat(64), KEY = '1'.repeat(64), APP = '2'.repeat(64);
const ana = 'b'.repeat(64), bob = 'c'.repeat(64), eve = 'd'.repeat(64);

describe('whose messages are welcome', () => {
  it('takes nobody for a stranger before the follow list is known', async () => {
    expect(isWelcome(await getDmPeople(ME, KEY), eve)).toBe(true);
    expect(isTrusted(await getDmPeople(ME, KEY), eve)).toBe(false); // but their pictures wait
    await acceptPeople(ME, KEY, [bob]);
    expect(isWelcome(await getDmPeople(ME, KEY), eve)).toBe(true);
  });

  it('knows those the user follows, wrote to or let in', async () => {
    await Promise.all([keepFollows(ME, KEY, [ana]), acceptPeople(ME, KEY, [bob])]); // at once, and nothing is lost
    const people = await getDmPeople(ME, KEY);
    expect([ana, bob, eve].map(p => isWelcome(people, p))).toEqual([true, true, false]);
  });

  it('counts a group on its own, and lets it in when a friend writes in it', async () => {
    const group = [ana, eve].sort().join();
    await keepFollows(ME, KEY, [bob]);
    const before = await getDmPeople(ME, KEY);
    expect(isRoomWelcome(before, [group], [eve])).toBe(false);
    expect(isRoomWelcome(before, [group], [eve, bob])).toBe(true);
    await acceptPeople(ME, KEY, [group]);
    const after = await getDmPeople(ME, KEY);
    expect(isRoomWelcome(after, [group], [eve])).toBe(true);
    expect([ana, eve].some(p => isTrusted(after, p))).toBe(false); // to let in a group is not to trust its people
  });

  it('hides a group until the user wants it back', async () => {
    const group = [ana, bob].join();
    await acceptPeople(ME, KEY, [group]);
    await pinRoom(ME, KEY, [group], true);
    await hideRoom(ME, KEY, [group]);
    const people = await getDmPeople(ME, KEY);
    expect([isHidden(people, [group]), isRoomWelcome(people, [group], [ana]), people.pinned]).toEqual([true, false, []]);
    expect(isHidden(people, [ana])).toBe(false);
    await showHiddenRooms(ME, KEY);
    expect(isHidden(await getDmPeople(ME, KEY), [group])).toBe(false);
  });

  it('never saves in the open who they are', async () => {
    await keepFollows(ME, KEY, [ana]);
    await pinRoom(ME, KEY, [bob], true);
    expect(JSON.stringify(store)).not.toContain(ana.slice(0, 16));
    expect(JSON.stringify(store)).not.toContain(bob.slice(0, 16));
    expect((await getDmPeople(ME, APP)).pinned).toEqual([]);
  });

  it('pins and unpins, and writes nothing when nothing changed', async () => {
    await pinRoom(ME, KEY, [ana], true);
    await pinRoom(ME, KEY, [bob], true);
    await pinRoom(ME, KEY, [ana], false);
    expect((await getDmPeople(ME, KEY)).pinned).toEqual([bob]);
    await acceptPeople(ME, KEY, [eve]);
    set.mockClear();
    await acceptPeople(ME, KEY, [eve]);
    expect(set).not.toHaveBeenCalled();
  });

  it('stays readable when the account moves to a signer app', async () => {
    await pinRoom(ME, KEY, [ana], true);
    await moveSealed(ME, KEY, APP);
    expect((await getDmPeople(ME, APP)).pinned).toEqual([ana]);
    await moveSealed(bob, KEY, APP); // an account without a list
    expect(Object.keys(store)).toHaveLength(1);
  });
});
