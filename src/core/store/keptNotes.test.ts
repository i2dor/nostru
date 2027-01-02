import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { DecryptedMessage } from '../dm/types';
import { getKeptNotes, keepNotes, mergeNotes } from './keptNotes';
import { moveSealed } from './reseal';

const store: Record<string, unknown> = {};
const set = vi.fn(async (o: object) => { Object.assign(store, o); });
beforeEach(() => {
  for (const k of Object.keys(store)) delete store[k];
  set.mockClear();
  let last: Promise<unknown> = Promise.resolve();
  vi.stubGlobal('navigator', { locks: { request: (_: string, work: () => Promise<unknown>) => (last = last.then(work)) } });
  vi.stubGlobal('chrome', { storage: { local: { get: async (k: string | string[]) => Object.fromEntries([k].flat().filter(x => x in store).map(x => [x, store[x]])), set } } });
});

const ME = 'a'.repeat(64), KEY = '1'.repeat(64), APP = '2'.repeat(64);
const note = (id: string, more: Partial<DecryptedMessage> = {}): DecryptedMessage =>
  ({ id, from: ME, people: [ME], content: `words of ${id}`, timestamp: 1, protocol: 'nip17', ...more });
const ids = async (key = KEY) => (await getKeptNotes(ME, key)).map(n => n.id);

describe('the copy of the notes to oneself', () => {
  it('keeps them, and nothing of other conversations', async () => {
    await Promise.all([keepNotes(ME, KEY, [note('a'), note('friend', { people: ['b'.repeat(64)] })]), keepNotes(ME, KEY, [note('b')])]); // at once
    expect(await ids()).toEqual(['a', 'b']);
    await keepNotes(ME, KEY, []); // a relay dropped them
    expect(await ids()).toEqual(['a', 'b']);
    expect(set).toHaveBeenCalledTimes(2);
  });

  it('forgets the words of a deleted note, also when a relay gives it back', async () => {
    await keepNotes(ME, KEY, [note('a'), note('b')]);
    await keepNotes(ME, KEY, [note('gone', { type: 'deletion', about: ['a'], content: '' })]);
    expect(await ids()).toEqual(['b', 'gone']);
    await keepNotes(ME, KEY, [note('a')]);
    expect(await ids()).toEqual(['b', 'gone']);
  });

  it('is the same list when nothing is new, so that nothing is written', () => {
    const kept = [note('a')];
    expect(mergeNotes(kept, [note('a')], ME)).toBe(kept);
  });

  it('is encrypted, and moves with the account to another key', async () => {
    await keepNotes(ME, KEY, [note('a')]);
    expect(JSON.stringify(store)).not.toContain('words');
    expect(await ids(APP)).toEqual([]);
    await moveSealed(ME, KEY, APP);
    expect(await ids(APP)).toEqual(['a']);
  });
});
