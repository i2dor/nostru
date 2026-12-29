import { describe, it, expect, vi, beforeEach } from 'vitest';
import { clearNewAccount, clearNoFollowsYet, hasNoFollowsYet, isNewAccount, markNewAccount } from './newAccount';

let session: Record<string, unknown> = {};
const A = 'a'.repeat(64);
const B = 'b'.repeat(64);

beforeEach(() => {
  session = {};
  vi.stubGlobal('chrome', { storage: { session: {
    get: async (key: string) => (key in session ? { [key]: session[key] } : {}),
    set: async (items: Record<string, unknown>) => { Object.assign(session, items); },
    remove: async (key: string) => { delete session[key]; },
  } } });
});

describe('an account made a moment ago', () => {
  it('stays without follows after the suggestions close, until a list is published', async () => {
    await markNewAccount(A);
    await clearNewAccount(A);
    expect(await isNewAccount(A)).toBe(false);
    expect(await hasNoFollowsYet(A)).toBe(true);
    await clearNoFollowsYet(A);
    expect(await hasNoFollowsYet(A)).toBe(false);
  });

  it('is never assumed for an imported account', async () => {
    await markNewAccount(A);
    expect(await hasNoFollowsYet(B)).toBe(false);
  });

  it('ends after an hour, since the key may be in use elsewhere by then', async () => {
    await markNewAccount(A);
    const key = Object.keys(session).find(k => k.includes('noFollowsYet'))!;
    session[key] = Date.now() - 61 * 60 * 1000;
    expect(await hasNoFollowsYet(A)).toBe(false);
  });
});
