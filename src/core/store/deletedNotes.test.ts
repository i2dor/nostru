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

import { addDeletedNote, getDeletedNotes } from './deletedNotes';

beforeEach(() => { store = {}; });

describe('deletedNotes', () => {
  it('remembers each post once, for its own account', async () => {
    await addDeletedNote('me', 'n1');
    await addDeletedNote('me', 'n1');
    await addDeletedNote('me', 'n2');
    expect(await getDeletedNotes('me')).toEqual(['n1', 'n2']);
    expect(await getDeletedNotes('other')).toEqual([]);
  });

  it('drops the oldest ones past the limit', async () => {
    store = { 'deletedNotes:me': Array.from({ length: 2000 }, (_, i) => `n${i}`) };
    await addDeletedNote('me', 'last');
    const list = await getDeletedNotes('me');
    expect([list.length, list[0], list[1999]]).toEqual([2000, 'n1', 'last']);
  });
});
