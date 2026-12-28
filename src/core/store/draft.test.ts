import { describe, it, expect, vi, beforeEach } from 'vitest';

const storageMock = (() => {
  let store: Record<string, unknown> = {};
  return {
    get: vi.fn(async (key: string) => ({ [key]: store[key] })),
    set: vi.fn(async (obj: Record<string, unknown>) => { Object.assign(store, obj); }),
    remove: vi.fn(async (key: string) => { delete store[key]; }),
    _reset: () => { store = {}; },
  };
})();

vi.stubGlobal('chrome', { storage: { local: storageMock } });

import { getDraft, saveDraft, clearDraft } from './draft';

const PUBKEY = 'aaa';
const KEY = `composer_draft:${PUBKEY}`;

describe('draft store (per-account B3)', () => {
  beforeEach(() => { storageMock._reset(); vi.clearAllMocks(); });

  it('getDraft returns empty string when no draft saved', async () => {
    storageMock.get.mockResolvedValueOnce({});
    expect(await getDraft(PUBKEY)).toBe('');
  });

  it('saveDraft persists text under per-account key', async () => {
    await saveDraft(PUBKEY, 'hello world');
    expect(storageMock.set).toHaveBeenCalledWith({ [KEY]: 'hello world' });
  });

  it('saveDraft removes key when text is empty', async () => {
    await saveDraft(PUBKEY, '');
    expect(storageMock.remove).toHaveBeenCalledWith(KEY);
    expect(storageMock.set).not.toHaveBeenCalled();
  });

  it('clearDraft removes the per-account key', async () => {
    await clearDraft(PUBKEY);
    expect(storageMock.remove).toHaveBeenCalledWith(KEY);
  });

  it('getDraft returns previously saved text', async () => {
    storageMock.get.mockResolvedValueOnce({ [KEY]: 'my draft' });
    expect(await getDraft(PUBKEY)).toBe('my draft');
  });
});
