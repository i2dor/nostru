import { beforeEach, describe, expect, it, vi } from 'vitest';
import { dropDrafts, getDrafts, markScheduled, putDraft, type Draft } from './drafts';
import { moveSealed } from './reseal';

const store: Record<string, unknown> = {};
let line: Promise<unknown> = Promise.resolve();
const locks = { request: (_name: string, what: () => Promise<unknown>) => { const work = line.catch(() => {}).then(what); line = work; return work; } };
beforeEach(() => {
  for (const k of Object.keys(store)) delete store[k];
  vi.stubGlobal('navigator', { locks });
  vi.stubGlobal('chrome', { storage: { local: {
    get: async (k: string | string[]) => Object.fromEntries([k].flat().filter(x => x in store).map(x => [x, store[x]])),
    set: async (o: object) => { Object.assign(store, o); },
    remove: async (k: string) => { delete store[k]; },
  } } });
});

const ME = 'a'.repeat(64), KEY = '1'.repeat(64), APP = '2'.repeat(64);
const draft = (id: string, text = `words of ${id}`): Draft => ({ id, at: 1, text, pictures: [] });
const texts = async (key = KEY) => (await getDrafts(ME, key)).map(d => d.text);

describe('drafts', () => {
  it('keeps several, the newest first, and one that is saved again only once', async () => {
    await Promise.all([putDraft(ME, KEY, draft('a')), putDraft(ME, KEY, draft('b'))]); // at once
    await putDraft(ME, KEY, draft('a', 'changed'));
    expect(await texts()).toEqual(['changed', 'words of b']);
    await dropDrafts(ME, KEY, ['a', 'gone']);
    expect(await texts()).toEqual(['words of b']);
    await dropDrafts(ME, KEY, ['b']);
    expect(store).toEqual({});
  });

  it('knows which ones have a time', async () => {
    await putDraft(ME, KEY, draft('a'));
    await putDraft(ME, KEY, draft('b'));
    await markScheduled(ME, KEY, 'a', true);
    expect((await getDrafts(ME, KEY)).map(d => !!d.scheduled)).toEqual([false, true]);
  });

  it('is encrypted, and moves with the account to another key', async () => {
    await putDraft(ME, KEY, draft('a'));
    expect(JSON.stringify(store)).not.toContain('words');
    expect(await texts(APP)).toEqual([]);
    await moveSealed(ME, KEY, APP);
    expect(await texts(APP)).toEqual(['words of a']);
  });
});
