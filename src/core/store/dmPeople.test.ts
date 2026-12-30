import { beforeEach, describe, expect, it, vi } from 'vitest';
import { acceptPeople, getDmPeople, isTrusted, isWelcome, keepFollows, pinPerson, resealDmPeople } from './dmPeople';

const store: Record<string, unknown> = {};
const set = vi.fn(async (o: object) => { Object.assign(store, o); });
beforeEach(() => {
  for (const k of Object.keys(store)) delete store[k];
  set.mockClear();
  vi.stubGlobal('chrome', { storage: { local: { get: async (k: string) => (k in store ? { [k]: store[k] } : {}), set } } });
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

  it('never saves in the open who they are', async () => {
    await keepFollows(ME, KEY, [ana]);
    await pinPerson(ME, KEY, bob, true);
    expect(JSON.stringify(store)).not.toContain(ana.slice(0, 16));
    expect(JSON.stringify(store)).not.toContain(bob.slice(0, 16));
    expect((await getDmPeople(ME, APP)).pinned).toEqual([]);
  });

  it('pins and unpins, and writes nothing when nothing changed', async () => {
    await pinPerson(ME, KEY, ana, true);
    await pinPerson(ME, KEY, bob, true);
    await pinPerson(ME, KEY, ana, false);
    expect((await getDmPeople(ME, KEY)).pinned).toEqual([bob]);
    await acceptPeople(ME, KEY, [eve]);
    set.mockClear();
    await acceptPeople(ME, KEY, [eve]);
    expect(set).not.toHaveBeenCalled();
  });

  it('stays readable when the account moves to a signer app', async () => {
    await pinPerson(ME, KEY, ana, true);
    await resealDmPeople(ME, KEY, APP);
    expect((await getDmPeople(ME, APP)).pinned).toEqual([ana]);
    await resealDmPeople(bob, KEY, APP); // an account without a list
    expect(Object.keys(store)).toHaveLength(1);
  });
});
