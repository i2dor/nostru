import { beforeEach, describe, expect, it, vi } from 'vitest';

const store: Record<string, unknown> = {};
const have = new Set<string>();
let answer = true;
vi.stubGlobal('chrome', {
  storage: { local: { get: async (key: string) => ({ [key]: store[key] }), set: async (data: Record<string, unknown>) => { Object.assign(store, data); } } },
  permissions: {
    contains: async ({ origins }: { origins: string[] }) => origins.every(o => have.has(o)),
    request: async ({ origins }: { origins: string[] }) => { if (answer) origins.forEach(o => have.add(o)); return answer; },
    remove: async ({ origins }: { origins: string[] }) => { origins.forEach(o => have.delete(o)); return true; },
  },
});

import { ALL_SITES, askAccess, askForSignIn, closedHost, giveBack, hasAccess, onClosedHost, patternOf, reach, setClosedHost } from './access';
import { setPageComments, setSitesOn } from './store/settings';

beforeEach(() => { delete store.settings; have.clear(); answer = true; setClosedHost(null); });

describe('access to websites', () => {
  it('goes back only when nothing that needs it is on', async () => {
    await askForSignIn();
    await setSitesOn(true);
    await setPageComments(true);
    await setSitesOn(false);
    await giveBack();
    expect(await hasAccess(ALL_SITES)).toBe(true);
    await setPageComments(false);
    await giveBack();
    expect(have.size).toBe(0);
  });

  it('leaves the access to single servers alone', async () => {
    await askAccess([patternOf('pay.example')]);
    await askAccess(ALL_SITES);
    await giveBack();
    expect([...have]).toEqual(['https://pay.example/*']);
  });
});

describe('a server that does not answer', () => {
  const silent = () => vi.stubGlobal('fetch', vi.fn(async () => { throw new TypeError('Failed to fetch'); }));

  it('is named, so that the user can allow it', async () => {
    silent();
    const told = vi.fn();
    const stop = onClosedHost(told);
    await expect(reach('https://pay.example/lnurlp/ana')).rejects.toThrow('pay.example did not answer');
    expect([closedHost(), told.mock.calls.length]).toEqual(['pay.example', 1]);
    stop();
  });

  it('is not asked about again once it is allowed, or when the time ran out', async () => {
    silent();
    have.add(patternOf('pay.example'));
    await expect(reach('https://pay.example/x')).rejects.toThrow('Failed to fetch');
    vi.stubGlobal('fetch', vi.fn(async () => { throw new DOMException('late', 'TimeoutError'); }));
    await expect(reach('https://other.example/x')).rejects.toThrow('late');
    expect(closedHost()).toBeNull();
  });
});
