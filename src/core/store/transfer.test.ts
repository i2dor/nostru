import { describe, it, expect, vi, beforeEach } from 'vitest';

let store: Record<string, unknown> = {};
vi.stubGlobal('chrome', {
  storage: {
    local: {
      get: vi.fn(async (key: string) => (key in store ? { [key]: store[key] } : {})),
      set: vi.fn(async (data: Record<string, unknown>) => { Object.assign(store, data); }),
    },
  },
});

import { countNew, exportSettings, importSettings, parseSettingsFile } from './transfer';

const ME = 'a'.repeat(64);
const OTHER = 'b'.repeat(64);
const [one, two, three] = ['1', '2', '3'].map(d => d.repeat(64));

beforeEach(() => { store = {}; });

describe('exportSettings', () => {
  it('never holds a key, a password, the wallet link or permissions', async () => {
    store = {
      'nostru:accounts': { accounts: [{ pubkey: ME, ncryptsec: 'SECRET' }], activeId: ME },
      [`nostru:paykey:${ME}`]: 'SECRET', [`nostru:paykeyOld:${ME}`]: ['SECRET'], [`nwcUri:${ME}`]: 'nostr+walletconnect://SECRET',
      [`nostru:permissions:${ME}`]: 'SECRET', [`composer_draft:${ME}`]: 'SECRET',
      settings: { openIn: 'tab', sitesOn: true, somethingNew: 'SECRET' },
      relays: [{ url: 'wss://a.example', read: true, write: false, token: 'SECRET' }],
      [`blocks:${ME}`]: [one],
    };
    const file = await exportSettings(ME);
    expect(JSON.stringify(file).includes('SECRET')).toBe(false);
    expect(file.settings.openIn).toBe('tab');
    expect(JSON.stringify(file)).not.toContain('sitesOn');
    expect(file.relays).toEqual([{ url: 'wss://a.example', read: true, write: false }]);
    expect(file.account).toEqual({ pubkey: ME, lists: { blocks: [one], mutes: [], bookmarks: [], pins: [] } });
  });
});

describe('importSettings', () => {
  it('brings back what was exported', async () => {
    store = {
      theme: 'light', spam_filter_enabled: false, settings: { openIn: 'tab', wideLayout: true, twoColumns: false, wotEnabled: false, pageComments: true, notifyPopups: false },
      [`relays:${ME}`]: [{ url: 'wss://a.example', read: true, write: false }], [`mutes:${ME}`]: [one],
    };
    const before = store;
    const text = JSON.stringify(await exportSettings(ME));
    store = {};
    await importSettings(parseSettingsFile(text), ME);
    expect(store).toMatchObject(before);
  });

  it('adds to the lists and removes nothing', async () => {
    store = { [`blocks:${ME}`]: [one, two] };
    const file = parseSettingsFile(JSON.stringify({ app: 'nostru', type: 'settings', version: 1, account: { pubkey: ME, lists: { blocks: [two, three] } } }));
    expect(await countNew(file, ME)).toBe(1);
    await importSettings(file, ME);
    expect(store).toEqual({ [`blocks:${ME}`]: [one, two, three] });
  });

  it('leaves the lists out when they belong to another account', async () => {
    const file = parseSettingsFile(JSON.stringify({ app: 'nostru', type: 'settings', version: 1, settings: { theme: 'light' }, account: { pubkey: OTHER, lists: { blocks: [one] } } }));
    expect(await countNew(file, ME)).toBe(null);
    await importSettings(file, ME);
    expect(store).toEqual({ theme: 'light' });
  });
});

describe('translation', () => {
  it('goes along, without what Nostru does not know', async () => {
    const text = (translation: unknown) => JSON.stringify({ app: 'nostru', type: 'settings', version: 1, settings: { translation } });
    await importSettings(parseSettingsFile(text({ how: 'ask', to: 'ro', reads: ['de', 'xx'], more: 1 })), ME);
    expect((await exportSettings(ME)).settings.translation).toEqual({ how: 'ask', to: 'ro', reads: ['de'] });
    expect(parseSettingsFile(text('ro')).settings.translation).toBeUndefined();
  });
});

describe('feed filters', () => {
  const RULES = 'nostru:feedRules';
  const fileWith = (feedRules: unknown) => parseSettingsFile(JSON.stringify({ app: 'nostru', type: 'settings', version: 1, settings: { feedRules } }));

  it('travel with the settings, and words are added to those already there', async () => {
    store = { [RULES]: { sensitive: 'hide', words: ['cats'], off: ['answers'] } };
    const text = JSON.stringify(await exportSettings(ME));
    store = { [RULES]: { sensitive: 'cover', words: ['dogs'], off: [] } };
    await importSettings(parseSettingsFile(text), ME);
    expect(store[RULES]).toEqual({ sensitive: 'hide', words: ['dogs', 'cats'], off: ['answers'] });
  });

  it('a file does not uncover sensitive posts', async () => {
    store = { [RULES]: { sensitive: 'hide', words: [], off: [] } };
    await importSettings(fileWith({ sensitive: 'show', words: ['cats'] }), ME);
    expect(store[RULES]).toEqual({ sensitive: 'hide', words: ['cats'], off: [] });
  });
});

describe('parseSettingsFile', () => {
  it('refuses other files and says why', () => {
    expect(() => parseSettingsFile('hello')).toThrow('cannot be read');
    expect(() => parseSettingsFile('[]')).toThrow('not a Nostru');
    expect(() => parseSettingsFile('{"app":"other"}')).toThrow('not a Nostru');
    expect(() => parseSettingsFile('{"app":"nostru","type":"settings","version":2}')).toThrow('newer');
  });

  it('drops values that it does not know', async () => {
    const file = parseSettingsFile(JSON.stringify({
      app: 'nostru', type: 'settings', version: 1,
      settings: { theme: 'pink', openIn: 5, wideLayout: 'yes', twoColumns: 2, extra: 1, sitesOn: true, lockAfter: 0, switches: { rightClick: 'no', sitesOn: true, lockAfter: 0 } },
      relays: ['wss://text', { url: 'http://a' }, { url: 'wss://ok.example' }, { url: 'wss://ok.example', read: false }, null],
      account: { pubkey: ME, lists: { blocks: [one, one, 'npub1x', 7], other: [one] } },
      'nostru:accounts': 'x',
    }));
    expect(file.relays).toEqual([{ url: 'wss://ok.example', read: false, write: true }]);
    expect(file.account?.lists).toEqual({ blocks: [one] });
    await importSettings(file, ME);
    expect(Object.keys(store).sort()).toEqual([`blocks:${ME}`, `relays:${ME}`]);
  });

  it('takes the level along, and only one that it knows', async () => {
    const file = (level: unknown) => JSON.stringify({ app: 'nostru', type: 'settings', version: 1, settings: { level }, relays: [] });
    expect(parseSettingsFile(file('standard')).settings.level).toBe('standard');
    expect(parseSettingsFile(file('boss')).settings.level).toBeUndefined();
  });
});
