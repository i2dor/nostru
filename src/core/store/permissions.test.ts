import { describe, it, expect, vi, beforeEach } from 'vitest';
import { forgetDecision, forgetSite, getAllPermissions, getDecision, READ_MS, readersOf, rememberDecision, removeOldPermissions } from './permissions';

let store: Record<string, unknown> = {};
let memory: Record<string, unknown> = {};
const area = (of: () => Record<string, unknown>) => ({
  get: async (key: string | null) => (key === null ? structuredClone(of()) : key in of() ? { [key]: structuredClone(of()[key]) } : {}),
  set: async (items: Record<string, unknown>) => { Object.assign(of(), structuredClone(items)); },
  remove: async (key: string) => { delete of()[key]; },
});

vi.stubGlobal('chrome', {
  storage: {
    local: area(() => store),
    session: area(() => memory),
  },
});

const site = 'https://a.example';

beforeEach(() => { store = {}; memory = {}; vi.useRealTimers(); });

describe('permissions', () => {
  it('keeps answers per account, site and action', async () => {
    await rememberDecision('me', site, 'sign:1', 'allow');
    expect(await getDecision('me', site, 'sign:1')).toBe('allow');
    expect(await getDecision('me', site, 'sign:7')).toBe(null);
    expect(await getDecision('me', 'https://b.example', 'sign:1')).toBe(null);
    expect(await getDecision('other', site, 'sign:1')).toBe(null);
  });

  it('does not lose answers given at the same time', async () => {
    await Promise.all([
      rememberDecision('me', site, 'sign:1', 'allow'),
      rememberDecision('me', site, 'decrypt', 'deny'),
      rememberDecision('me', 'https://b.example', 'identity', 'allow'),
    ]);
    expect(await getAllPermissions('me')).toEqual({
      [site]: { 'sign:1': 'allow', decrypt: 'deny' },
      'https://b.example': { identity: 'allow' },
    });
  });

  it('does not save an answer for an action that is always asked', async () => {
    await rememberDecision('me', site, 'sign:0', 'allow');
    expect(store).toEqual({});
  });

  it('forgets one answer, then the site when none is left', async () => {
    await rememberDecision('me', site, 'sign:1', 'allow');
    await rememberDecision('me', site, 'encrypt', 'allow');
    await forgetDecision('me', site, 'sign:1');
    expect(await getAllPermissions('me')).toEqual({ [site]: { encrypt: 'allow' } });
    await forgetDecision('me', site, 'encrypt');
    expect(await getAllPermissions('me')).toEqual({});
    await rememberDecision('me', site, 'sign:1', 'deny');
    await forgetSite('me', site);
    expect(await getAllPermissions('me')).toEqual({});
  });

  it('lets a site read private messages for an hour, and keeps nothing of it on the disk', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    await rememberDecision('me', site, 'decrypt', 'allow');
    expect(JSON.stringify(store)).not.toContain('decrypt');
    expect(await getDecision('me', site, 'decrypt')).toBe('allow');
    expect(await getDecision('other', site, 'decrypt')).toBe(null);
    expect(await getDecision('me', 'https://b.example', 'decrypt')).toBe(null);
    expect(Object.keys(await readersOf('me'))).toEqual([site]);
    vi.setSystemTime(Date.now() + READ_MS + 1);
    expect(await getDecision('me', site, 'decrypt')).toBe(null);
    await rememberDecision('me', site, 'decrypt', 'allow');
    await forgetDecision('me', site, 'decrypt');
    expect(await getDecision('me', site, 'decrypt')).toBe(null);
    await rememberDecision('me', site, 'decrypt', 'allow');
    await forgetSite('me', site);
    expect(await getDecision('me', site, 'decrypt')).toBe(null);
  });

  it('no longer counts a lasting yes for reading messages from an older version, nor one over http', async () => {
    store['nip07Permissions:me'] = { [site]: { decrypt: 'allow', 'sign:1': 'allow' }, 'http://c.example': { 'sign:1': 'allow', 'sign:7': 'deny' }, 'http://d.example': { identity: 'allow' }, 'http://localhost:3000': { 'sign:1': 'allow' } };
    expect(await getAllPermissions('me')).toEqual({ [site]: { 'sign:1': 'allow' }, 'http://c.example': { 'sign:7': 'deny' }, 'http://localhost:3000': { 'sign:1': 'allow' } });
    expect(await getDecision('me', site, 'decrypt')).toBe(null);
    for (const action of ['identity', 'sign:1', 'decrypt'] as const) {
      await rememberDecision('me', 'http://c.example', action, 'allow');
      expect(await getDecision('me', 'http://c.example', action)).toBe(null);
    }
  });

  it('drops the old site-wide answers and uses none of them', async () => {
    store.nip07Permissions = { [site]: 'allow' };
    expect(await getDecision('me', site, 'sign:1')).toBe(null);
    await removeOldPermissions();
    expect(store).toEqual({});
    store['nip07Permissions:broken'] = { [site]: null };
    memory = {}; // the next start of Chrome
    store['nip07Permissions:me'] = { [site]: { decrypt: 'allow', 'sign:23194': 'allow', 'sign:1': 'allow', 'sign:7': 'deny' } };
    await removeOldPermissions();
    expect(store).toEqual({ 'nip07Permissions:broken': {}, 'nip07Permissions:me': { [site]: { 'sign:1': 'allow', 'sign:7': 'deny' } } });
  });
});
