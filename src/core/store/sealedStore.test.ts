import { beforeEach, describe, expect, it, vi } from 'vitest';
import { asideKey, readSealed, writeSealed } from './sealedStore';

const [ME, OLD, NEW] = ['a', '1', '2'].map(c => c.repeat(64));
const local: Record<string, unknown> = {};
let session: Record<string, unknown> = {};
const area = (store: () => Record<string, unknown>) => ({
  get: async (k: string) => (k in store() ? { [k]: store()[k] } : {}),
  set: async (o: object) => { Object.assign(store(), o); },
  remove: async (k: string) => { delete store()[k]; },
});
beforeEach(() => {
  for (const k of Object.keys(local)) delete local[k];
  session = { 'nostru:session': { pubkey: ME, clientHex: NEW } };
  vi.stubGlobal('chrome', { storage: { local: area(() => local), session: area(() => session) } });
});

describe('what is saved encrypted', () => {
  it('is not written over by a window that still holds the old key', async () => {
    await writeSealed(ME, 'notes', NEW, 'label', 'new notes');
    await expect(writeSealed(ME, 'notes', OLD, 'label', 'old notes')).rejects.toThrow('another window');
    await expect(writeSealed(ME, 'notes', OLD, 'label', null)).rejects.toThrow('another window');
    expect(await readSealed('notes', NEW, 'label')).toBe('new notes');
  });

  it('is put aside when the key that opened it is gone', async () => {
    session = { 'nostru:session': { pubkey: ME, clientHex: OLD } };
    await writeSealed(ME, 'notes', OLD, 'label', 'old notes');
    session = { 'nostru:session': { pubkey: ME, clientHex: NEW } };
    expect(await readSealed('notes', NEW, 'label')).toBeNull();
    await writeSealed(ME, 'notes', NEW, 'label', 'new notes');
    expect(await readSealed('notes', NEW, 'label')).toBe('new notes');
    expect(await readSealed(asideKey('notes'), OLD, 'label')).toBe('old notes');
  });

  it('is changed and taken away as usual with its own key', async () => {
    await writeSealed(ME, 'notes', NEW, 'label', 'one');
    await writeSealed(ME, 'notes', NEW, 'label', 'two');
    expect(await readSealed('notes', NEW, 'label')).toBe('two');
    await writeSealed(ME, 'notes', NEW, 'label', null);
    expect(local).toEqual({});
  });
});
