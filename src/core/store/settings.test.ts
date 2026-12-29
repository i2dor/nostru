import { describe, it, expect, vi, beforeEach } from 'vitest';

const memStore: Record<string, unknown> = {};

vi.stubGlobal('chrome', {
  storage: {
    local: {
      get: vi.fn(async (key: string) => ({ [key]: memStore[key] })),
      set: vi.fn(async (data: Record<string, unknown>) => { Object.assign(memStore, data); }),
    },
  },
});

import { getOpenIn, setOpenIn, getShowMovedPayments, setShowMovedPayments, getWideLayout, setWideLayout } from './settings';

beforeEach(() => {
  delete memStore['settings'];
});

describe('openIn', () => {
  it('is the side panel until changed', async () => {
    expect(await getOpenIn()).toBe('panel');
    await setOpenIn('tab');
    expect(await getOpenIn()).toBe('tab');
    expect(await getWideLayout()).toBe(false);
  });

  it('is a tab for whoever had the old new-tab setting on, until they choose', async () => {
    memStore['settings'] = { newTabOverride: true };
    expect(await getOpenIn()).toBe('tab');
    await setWideLayout(true);
    expect(await getOpenIn()).toBe('tab');
    await setOpenIn('panel');
    expect(await getOpenIn()).toBe('panel');
  });
});

describe('showMovedPayments', () => {
  it('is off until turned on, and stays on', async () => {
    expect(await getShowMovedPayments()).toBe(false);
    await setShowMovedPayments(true);
    await setWideLayout(true);
    expect(await getShowMovedPayments()).toBe(true);
  });
});
