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

import { getOpenIn, setOpenIn, getRightClick, setRightClick, getClipSource, setClipSource, getShowAlt, setShowAlt, getPageComments, getPagesOffered, setPagesOffered, setPageComments, getShowMovedPayments, setShowMovedPayments, getWideLayout, setWideLayout, getTwoColumns, setTwoColumns } from './settings';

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

describe('twoColumns', () => {
  it('is on until turned off, also for settings saved by an older version', async () => {
    memStore['settings'] = { wideLayout: true };
    expect(await getTwoColumns()).toBe(true);
    await setTwoColumns(false);
    expect(await getTwoColumns()).toBe(false);
    expect(await getWideLayout()).toBe(true);
  });
});

describe('rightClick', () => {
  it('is on until turned off, also for settings saved by an older version', async () => {
    memStore['settings'] = { openIn: 'tab' };
    expect(await getRightClick()).toBe(true);
    await setRightClick(false);
    expect(await getRightClick()).toBe(false);
    expect(await getOpenIn()).toBe('tab');
  });
});

describe('pageComments', () => {
  it('is off until turned on', async () => {
    memStore['settings'] = { openIn: 'tab' };
    expect(await getPageComments()).toBe(false);
    await setPageComments(true);
    expect(await getPageComments()).toBe(true);
  });
});

describe('the card about comments on web pages', () => {
  it('shows until it is answered, and turns nothing on by itself', async () => {
    expect(await getPagesOffered()).toBe(false);
    await setPagesOffered(true);
    expect(await getPagesOffered()).toBe(true);
    expect(await getPageComments()).toBe(false);
  });
});

describe('clipSource', () => {
  it('is on until the user leaves the source out, then stays that way', async () => {
    expect(await getClipSource()).toBe(true);
    await setClipSource(false);
    expect(await getClipSource()).toBe(false);
    expect(await getShowAlt()).toBe(true);
    await setShowAlt(false);
    expect(await getShowAlt()).toBe(false);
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
