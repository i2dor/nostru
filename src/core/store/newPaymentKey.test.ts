import { describe, it, expect, vi, beforeEach } from 'vitest';
import { madeAt, makeNewPaymentKey, switchToPastedKey } from './newPaymentKey';
import { loadPaymentKeys, setPaymentKey } from './paymentKey';
import { getSpSettings, setSpSettings } from './spSettings';

let store: Record<string, unknown> = {};
let refuseKeys = false;
vi.stubGlobal('chrome', {
  storage: {
    local: {
      get: async (keys: string | string[]) => Object.fromEntries([keys].flat().filter(k => k in store).map(k => [k, structuredClone(store[k])])),
      set: async (items: Record<string, unknown>) => {
        if (refuseKeys && Object.keys(items).some(k => k.startsWith('nostru:paykey'))) throw new Error('full');
        Object.assign(store, structuredClone(items));
      },
    },
  },
});

const PUB = 'a'.repeat(64);
const SOCIAL = 'b'.repeat(64);
const OLD = '1'.padStart(64, '0');
const settings = { on: true, saved: true, since: 1000 };

beforeEach(async () => {
  store = {};
  refuseKeys = false;
  await setPaymentKey(PUB, OLD, SOCIAL);
  await setSpSettings(PUB, settings);
});

describe('makeNewPaymentKey', () => {
  it('uses a new key, keeps the old one and asks to save again', async () => {
    const before = Math.floor(Date.now() / 1000);
    await makeNewPaymentKey(PUB, SOCIAL, settings);
    const keys = await loadPaymentKeys(PUB, SOCIAL);
    expect(keys).toHaveLength(2);
    expect(keys[0]).not.toBe(OLD);
    expect(keys[1]).toBe(OLD);
    const now = await getSpSettings(PUB);
    expect(now).toMatchObject({ on: true, saved: false });
    expect(madeAt(now!, keys[0], true)).toBeGreaterThanOrEqual(before);
    expect(madeAt(now!, OLD, false)).toBe(1000);
  });

  it('leaves the old key in use when the new one cannot be stored', async () => {
    refuseKeys = true;
    await expect(makeNewPaymentKey(PUB, SOCIAL, settings)).rejects.toThrow('full');
    expect(await loadPaymentKeys(PUB, SOCIAL)).toEqual([OLD]);
    expect(await getSpSettings(PUB)).toMatchObject({ on: true, saved: false });
    expect(madeAt((await getSpSettings(PUB))!, OLD, true)).toBe(1000);
  });
});

describe('switchToPastedKey', () => {
  const PASTED = '2'.padStart(64, '0');

  it('does not know the date of a pasted key, and keeps the date of the one before', async () => {
    await switchToPastedKey(PUB, PASTED, SOCIAL, settings);
    const now = (await getSpSettings(PUB))!;
    expect(await loadPaymentKeys(PUB, SOCIAL)).toEqual([PASTED, OLD]);
    expect(now).toMatchObject({ on: true, saved: true });
    expect(madeAt(now, PASTED, true)).toBeUndefined();
    expect(madeAt(now, OLD, false)).toBe(1000);
  });

  it('knows the date again when a key made here comes back', async () => {
    await switchToPastedKey(PUB, PASTED, SOCIAL, settings);
    await switchToPastedKey(PUB, OLD, SOCIAL, (await getSpSettings(PUB))!);
    const now = (await getSpSettings(PUB))!;
    expect(madeAt(now, OLD, true)).toBe(1000);
    expect(madeAt(now, PASTED, false)).toBeUndefined();
  });

  it('never gives the pasted key the date before it, even when it cannot be stored', async () => {
    refuseKeys = true;
    await expect(switchToPastedKey(PUB, PASTED, SOCIAL, settings)).rejects.toThrow('full');
    const now = (await getSpSettings(PUB))!;
    expect(madeAt(now, PASTED, true)).toBeUndefined();
    expect(madeAt(now, OLD, true)).toBe(1000);
  });

  it('does not know the date of a key whose date was never kept', async () => {
    const plain = { on: true, saved: true };
    await makeNewPaymentKey(PUB, SOCIAL, plain);
    expect(madeAt((await getSpSettings(PUB))!, OLD, false)).toBeUndefined();
  });
});
