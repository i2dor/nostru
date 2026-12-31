import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const { letGo } = vi.hoisted(() => ({ letGo: vi.fn() }));
vi.mock('../ndk/instance', () => ({ holdRelays: () => letGo }));

import { canBeWatched, watchPaid, type Bill } from './settled';

const CODE = 'lnbc210n1abc';
const [ANA, SHOP, EVE] = ['a', 'b', 'c'].map(c => c.repeat(64));
const bill: Bill = { code: CODE, verify: null, receipt: { to: ANA, key: SHOP, relays: ['wss://r.test'] } };
let hear: (event: object) => void = () => {};
const end = vi.fn();
const ndk = { subscribe: vi.fn(() => ({ on: (_: string, use: (event: object) => void) => { hear = use; }, stop: end })) } as unknown as Parameters<typeof watchPaid>[0];
const answers = (...all: object[]) => vi.stubGlobal('fetch', vi.fn(async () => ({ ok: true, json: async () => (all.length > 1 ? all.shift() : all[0]) })));

beforeEach(() => { vi.useFakeTimers(); vi.clearAllMocks(); });
afterEach(() => { vi.useRealTimers(); });

describe('watchPaid', () => {
  it('asks the service until it says that this invoice was paid', async () => {
    answers({ settled: false }, { settled: true, pr: 'lnbc1other' }, { settled: true, pr: CODE.toUpperCase() });
    const paid = vi.fn();
    watchPaid(null, { ...bill, verify: 'https://pay.test/v/1' }, paid);
    await vi.advanceTimersByTimeAsync(6500);
    expect(paid).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(30_000);
    expect(paid).toHaveBeenCalledTimes(1);
    expect(fetch).toHaveBeenCalledTimes(3);
  });

  it('knows the receipt of this invoice, signed by the right service', () => {
    const paid = vi.fn();
    watchPaid(ndk, bill, paid);
    hear({ pubkey: EVE, tags: [['bolt11', CODE]] });
    hear({ pubkey: SHOP, tags: [['bolt11', 'lnbc1other']] });
    hear({ pubkey: SHOP, tags: [] });
    expect(paid).not.toHaveBeenCalled();
    hear({ pubkey: SHOP, tags: [['bolt11', CODE.toUpperCase()]] });
    hear({ pubkey: SHOP, tags: [['bolt11', CODE]] });
    expect(paid).toHaveBeenCalledTimes(1);
    expect(end).toHaveBeenCalledTimes(1);
    expect(letGo).toHaveBeenCalledTimes(1);
  });

  it('ends when the window closes, also while the service is slow', async () => {
    let answer: (value: object) => void = () => {};
    vi.stubGlobal('fetch', vi.fn(() => new Promise(resolve => { answer = resolve; })));
    const paid = vi.fn();
    const stop = watchPaid(null, { ...bill, verify: 'https://pay.test/v/1' }, paid);
    await vi.advanceTimersByTimeAsync(3500);
    stop();
    answer({ ok: true, json: async () => ({ settled: true }) });
    await vi.advanceTimersByTimeAsync(30_000);
    expect(paid).not.toHaveBeenCalled();
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it('goes on when the service does not answer', async () => {
    const down = vi.fn(async () => { throw new Error('offline'); });
    vi.stubGlobal('fetch', down);
    const stop = watchPaid(null, { ...bill, verify: 'https://pay.test/v/1' }, () => {});
    await vi.advanceTimersByTimeAsync(9500);
    expect(down).toHaveBeenCalledTimes(3);
    stop();
  });

  it('says when nobody will tell', () => {
    expect(canBeWatched(bill)).toBe(true);
    expect(canBeWatched({ ...bill, receipt: null })).toBe(false);
  });
});
