import { beforeEach, describe, expect, it, vi } from 'vitest';
import { boxKey, clearDraft, getDraft, saveDraft } from './draft';
import { hasSealed, moveSealed } from './reseal';

const [ME, KEY, APP] = ['a', '1', '2'].map(c => c.repeat(64));
const local: Record<string, unknown> = {};
let session: Record<string, unknown> = {};
const area = (store: () => Record<string, unknown>) => ({
  get: async (k: string | string[]) => Object.fromEntries([k].flat().filter(x => x in store()).map(x => [x, store()[x]])),
  set: async (o: object) => { Object.assign(store(), o); },
  remove: async (k: string) => { delete store()[k]; },
});
const open = (hex: string) => { session = { 'nostru:session': { pubkey: ME, hex } }; };
beforeEach(() => {
  for (const k of Object.keys(local)) delete local[k];
  open(KEY);
  vi.stubGlobal('chrome', { storage: { local: area(() => local), session: area(() => session) } });
});

describe('the text in the box', () => {
  it('is saved encrypted, for its account alone', async () => {
    expect(await getDraft(ME)).toBe('');
    await saveDraft(ME, 'not yet');
    expect(JSON.stringify(local)).not.toContain('not yet');
    expect(await getDraft(ME)).toBe('not yet');
    session = {};
    expect(await getDraft(ME)).toBe('');
    await saveDraft(ME, 'written while it closes');
    open(KEY);
    expect(await getDraft(ME)).toBe('not yet');
    await clearDraft(ME);
    expect(local).toEqual({});
  });

  it('of an older version is kept, and encrypted at the first look', async () => {
    local[boxKey(ME)] = 'plain text';
    expect(await hasSealed(ME)).toBe(false);
    expect(await getDraft(ME)).toBe('plain text');
    expect(JSON.stringify(local)).not.toContain('plain text');
    expect(await getDraft(ME)).toBe('plain text');
  });

  it('is the last one that was written', async () => {
    await Promise.all([saveDraft(ME, 'a'), saveDraft(ME, 'ab'), saveDraft(ME, ''), saveDraft(ME, 'abc')]);
    expect(await getDraft(ME)).toBe('abc');
  });

  it('goes on when the account gets another key', async () => {
    await saveDraft(ME, 'not yet');
    expect(await hasSealed(ME)).toBe(true);
    await moveSealed(ME, KEY, APP);
    open(APP);
    expect(await getDraft(ME)).toBe('not yet');
  });
});
