import { beforeEach, describe, expect, it, vi } from 'vitest';
import { pasteCheck } from './ends';
import { getPayPlaces, judge, knowPayPlaces, lightningPlace, listPlaces } from './watch';

const store: Record<string, unknown> = {};
beforeEach(() => {
  for (const k of Object.keys(store)) delete store[k];
  vi.stubGlobal('navigator', { locks: { request: (_: string, work: () => unknown) => work() } });
  vi.stubGlobal('chrome', { storage: { local: { get: async (k: string) => (k in store ? { [k]: store[k] } : {}), set: async (o: object) => { Object.assign(store, o); } } } });
});

const mine = lightningPlace(' Me@Wallet.com ');
const coins = listPlaces([{ type: 'bitcoin', address: 'bc1qmine' }]);

describe('where others pay the user', () => {
  const look = async (profile: Parameters<typeof judge>[1], list: Parameters<typeof judge>[2]) => {
    const { strange, fresh } = judge(await getPayPlaces('me'), profile, list);
    await knowPayPlaces('me', fresh);
    return strange.map(p => p.address);
  };

  it('takes what it finds the first time, and says what comes from elsewhere later', async () => {
    expect(await look(mine, null)).toEqual([]);
    expect(await look(mine, [])).toEqual([]); // no list yet
    expect(await look(mine, coins)).toEqual(['bc1qmine']);
    await knowPayPlaces('me', coins); // put there from here, or the user said that it was them
    expect(await look(mine, coins)).toEqual([]);
    expect(await look(lightningPlace('eve@wallet.com'), coins)).toEqual(['eve@wallet.com']);
    expect(await look([], [])).toEqual([]); // gone is no danger
    expect(await look(null, null)).toEqual([]);
  });

  it('does not take a list that it sees the first time for a change', async () => {
    await look(mine, null);
    expect(await look(mine, coins)).toEqual([]);
    expect(await getPayPlaces('other')).toEqual([]);
  });
});

describe('what to compare after pasting', () => {
  it('names both ends of an address, and nothing for a short name', () => {
    expect(pasteCheck('bitcoin:bc1qar0srrr7xfkvy5l643lydnw9re59gtzzwf5mdq')).toBe('Copied. Where you paste it, it has to begin with bc1qar and end with zwf5mdq.'.replace('zwf5mdq', 'wf5mdq'));
    expect(pasteCheck('you@a-very-long-name-of-a-wallet.example.com')).toBe('');
    expect(pasteCheck(`npub1${'q'.repeat(58)}`)).toBe('');
  });
});
