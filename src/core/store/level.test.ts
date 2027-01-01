import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  chooseLevel, closeNews, countDay, getView, invitation, isNews, keepInMenu, menuOf, notNow, onView, opened, readView, startSimple, stayHere, today, tryNext, wayBack,
} from './level';

let store: Record<string, unknown> = {};
let listeners: ((c: object) => void)[] = [];
beforeEach(() => {
  store = {}; listeners = [];
  vi.stubGlobal('chrome', { storage: { local: {
    get: async (k: string) => ({ [k]: store[k] }),
    set: async (v: Record<string, unknown>) => { Object.assign(store, v); for (const tell of listeners) tell(Object.fromEntries(Object.entries(v).map(([k, newValue]) => [k, { newValue }]))); },
    onChanged: { addListener: (f: () => void) => listeners.push(f), removeListener: () => { listeners = []; } },
  } } });
});
afterEach(() => { vi.unstubAllGlobals(); });

const use = async (from: number, days: number) => { for (let i = 0; i < days; i++) await countDay(`day ${from + i}`); };

describe('how much of Nostru is in sight', () => {
  it('stays complete for whoever had Nostru before, and starts simple on a new computer', async () => {
    expect((await getView()).level).toBe('genius');
    expect(isNews(await getView(), 'live')).toBe(true);
    await startSimple();
    const view = await getView();
    expect(view.level).toBe('simple');
    expect(view.news.closed).toBe(true);
    expect(isNews(view, 'live')).toBe(false);
  });

  it('puts in the menu what the level has, and the rest under More', () => {
    expect(menuOf({ level: 'simple', kept: [] }, 10)).toEqual({ menu: ['feed', 'notifications', 'messages', 'search'], more: ['notes', 'pages', 'wallet', 'live', 'saved', 'drafts'] });
    expect(menuOf({ level: 'standard', kept: [] }, 10).more).toEqual(['saved', 'drafts']);
    expect(menuOf({ level: 'genius', kept: [] }, 10).more).toEqual([]);
    expect(menuOf({ level: 'simple', kept: ['notes'] }, 9).menu).toEqual(['feed', 'notifications', 'messages', 'notes', 'search']);
  });

  it('never loses a place when there is little room', () => {
    for (const level of ['simple', 'standard', 'genius'] as const) for (const room of [4, 6, 7]) {
      const { menu, more } = menuOf({ level, kept: ['drafts'] }, room);
      expect(menu.length).toBeLessThanOrEqual(room);
      expect([...menu, ...more].sort()).toEqual(['drafts', 'feed', 'live', 'messages', 'notes', 'notifications', 'pages', 'saved', 'search', 'wallet']);
      expect(menu).toContain('messages');
    }
  });

  it('reads nonsense as nothing', () => {
    expect(readView({ level: 'boss', kept: ['wallet', 'x'], days: 'many', cameFrom: 3, news: 5 })).toMatchObject({ level: 'genius', kept: ['wallet'], days: 0 });
    expect(readView({ news: { id: 'older', closed: true, opened: ['live'] } }).news).toEqual({ id: '0.1.32', closed: false, opened: [] });
  });

  it('counts a day once', async () => {
    await Promise.all([countDay('a'), countDay('a'), countDay('b')]);
    expect((await getView()).days).toBe(2);
    expect(today(new Date(2026, 11, 31, 23, 59))).toBe('2026-12-31');
  });
});

describe('the invitation to the next level', () => {
  it('comes after five days of use, once more after fifteen, and then never', async () => {
    await startSimple();
    await use(0, 4);
    expect(invitation(await getView())).toBeNull();
    await use(4, 1);
    expect(invitation(await getView())).toBe('standard');
    await notNow();
    await use(5, 14);
    expect(invitation(await getView())).toBeNull();
    await use(19, 1);
    expect(invitation(await getView())).toBe('standard');
    await notNow();
    await use(20, 100);
    expect(invitation(await getView())).toBeNull();
  });

  it('has a way back, after which nobody asks again', async () => {
    await startSimple();
    await use(0, 5);
    await tryNext();
    expect(await getView()).toMatchObject({ level: 'standard', cameFrom: 'simple' });
    expect(invitation(await getView())).toBeNull();
    await wayBack();
    await use(5, 60);
    const view = await getView();
    expect(view.level).toBe('simple');
    expect(view.cameFrom).toBeUndefined();
    expect(invitation(view)).toBeNull();
  });

  it('goes on to the last level after twenty more days', async () => {
    await startSimple();
    await use(0, 5);
    await tryNext();
    await stayHere();
    await use(5, 19);
    expect(invitation(await getView())).toBeNull();
    await use(24, 1);
    expect(invitation(await getView())).toBe('genius');
    await tryNext();
    await stayHere();
    await use(25, 50);
    expect(invitation(await getView())).toBeNull();
  });

  it('leaves alone who chose less by hand', async () => {
    await chooseLevel('simple');
    await use(0, 50);
    expect(invitation(await getView())).toBeNull();
    await chooseLevel('standard');
    await use(50, 20);
    expect(invitation(await getView())).toBe('genius');
  });
});

describe('the news', () => {
  it('has a dot until its place is opened, and a card until it is closed', async () => {
    const seen: string[] = [];
    const stop = onView(view => seen.push(view.level));
    await opened('live');
    await opened('live');
    await opened('wallet');
    await closeNews();
    const view = await getView();
    expect([isNews(view, 'live'), isNews(view, 'notes'), isNews(view, 'wallet')]).toEqual([false, true, false]);
    expect(view.news.closed).toBe(true);
    expect(seen).toHaveLength(2); // only what really changed is saved
    stop();
    await keepInMenu('saved', true);
    await keepInMenu('drafts', true);
    await keepInMenu('saved', false);
    expect((await getView()).kept).toEqual(['drafts']);
    expect(seen).toHaveLength(2);
  });
});
