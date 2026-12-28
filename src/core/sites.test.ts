import { describe, it, expect, vi, beforeEach } from 'vitest';

let sitesOn: unknown;
let registered: { id: string; js: string[]; world?: string }[] = [];
vi.stubGlobal('chrome', {
  storage: { local: { get: vi.fn(async () => ({ settings: { sitesOn } })) } },
  scripting: {
    getRegisteredContentScripts: vi.fn(async () => registered.map(s => ({ ...s }))),
    registerContentScripts: vi.fn(async (list: typeof registered) => {
      for (const s of list) if (registered.some(r => r.id === s.id)) throw new Error(`Duplicate script ID '${s.id}'`);
      registered.push(...list);
    }),
    unregisterContentScripts: vi.fn(async ({ ids }: { ids: string[] }) => { registered = registered.filter(r => !ids.includes(r.id)); }),
  },
});

import { applySites } from './sites';

beforeEach(() => { sitesOn = undefined; registered = []; });

describe('applySites', () => {
  it('puts nothing in web pages until the user turns it on', async () => {
    await applySites();
    expect(registered).toEqual([]);
    sitesOn = true;
    await applySites();
    expect(registered.map(s => [s.js[0], s.world])).toEqual([['content-scripts/content.js', undefined], ['content-scripts/nostr-provider.js', 'MAIN']]);
    sitesOn = false;
    await applySites();
    expect(registered).toEqual([]);
  });

  it('copes with two calls at once and with a half registration', async () => {
    sitesOn = true;
    registered = [{ id: 'nostru-bridge', js: ['old.js'] }];
    await Promise.all([applySites(), applySites()]);
    expect(registered.map(s => s.js[0])).toEqual(['content-scripts/content.js', 'content-scripts/nostr-provider.js']);
  });
});
