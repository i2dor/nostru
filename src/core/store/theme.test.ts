import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { followLooks, getLooks, getTheme, readLooks, setLooks, setTheme } from './theme';

let store: Record<string, unknown> = {};
let stored: ((c: object) => void)[] = [];
let system: { matches: boolean; change?: () => void };
const classes = new Set<string>();
const style = { fontSize: '', setProperty: vi.fn() };

beforeEach(() => {
  store = {}; stored = []; classes.clear(); system = { matches: false };
  vi.stubGlobal('chrome', { storage: { local: {
    get: async (k: string) => ({ [k]: store[k] }),
    set: async (v: object) => { Object.assign(store, v); for (const tell of stored) tell(v); },
    onChanged: { addListener: (f: () => void) => stored.push(f), removeListener: () => { stored = []; } },
  } } });
  vi.stubGlobal('document', { documentElement: { style, classList: { toggle: (name: string, on: boolean) => { if (on) classes.add(name); else classes.delete(name); } } } });
  vi.stubGlobal('window', { matchMedia: () => Object.assign(system, { addEventListener: (_: string, f: () => void) => { system.change = f; }, removeEventListener: () => { system.change = undefined; } }) });
});
afterEach(() => { vi.unstubAllGlobals(); });
const settle = () => new Promise(resolve => { setTimeout(resolve, 0); });

describe('how Nostru looks', () => {
  it('is dark until the user chooses, as before', async () => {
    expect(await getTheme()).toBe('dark');
    store.theme = 'purple';
    expect(await getTheme()).toBe('dark');
  });

  it('follows the computer, and every change of the settings', async () => {
    store.theme = 'system';
    const stop = followLooks();
    await settle();
    expect([...classes]).toEqual([]);
    system.matches = true;
    system.change?.();
    await settle();
    expect([...classes]).toEqual(['dark']);
    await setTheme('black');
    await setLooks({ accent: 'teal', text: 'large', compact: true, discreet: true });
    await settle();
    expect([...classes].sort()).toEqual(['black', 'compact', 'dark', 'discreet']);
    expect(style.fontSize).toBe('18px');
    expect(style.setProperty).toHaveBeenLastCalledWith('--accent', '13 148 136');
    stop();
    expect(stored).toEqual([]);
  });

  it('keeps what was not changed, and takes nothing it does not know', async () => {
    await setLooks({ compact: true });
    await setLooks({ text: 'small' });
    expect(await getLooks()).toEqual({ accent: 'violet', text: 'small', compact: true, discreet: false, statuses: true, menu: 'top' });
    expect(readLooks({ accent: 'toString', text: 7, compact: 'yes', menu: 'under', other: 1 })).toEqual({});
    expect(readLooks({ menu: 'left' })).toEqual({ menu: 'left' });
    expect(readLooks(null)).toEqual({});
  });
});
