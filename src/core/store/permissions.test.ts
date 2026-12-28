import { describe, it, expect, vi, beforeEach } from 'vitest';
import { forgetDecision, forgetSite, getAllPermissions, getDecision, rememberDecision, removeOldPermissions } from './permissions';

let store: Record<string, unknown> = {};

vi.stubGlobal('chrome', {
  storage: {
    local: {
      get: async (key: string) => (key in store ? { [key]: structuredClone(store[key]) } : {}),
      set: async (items: Record<string, unknown>) => { Object.assign(store, structuredClone(items)); },
      remove: async (key: string) => { delete store[key]; },
    },
  },
});

const site = 'https://a.example';

beforeEach(() => { store = {}; });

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

  it('drops the old site-wide answers and uses none of them', async () => {
    store.nip07Permissions = { [site]: 'allow' };
    expect(await getDecision('me', site, 'sign:1')).toBe(null);
    await removeOldPermissions();
    expect(store).toEqual({});
  });
});
