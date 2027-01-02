import { beforeEach, expect, it, vi } from 'vitest';
import { feedbackKey, getFeedback, saveFeedback } from './feedback';

const [ME, KEY] = ['a', '1'].map(c => c.repeat(64));
const local: Record<string, unknown> = {};
let session: Record<string, unknown> = {};
const area = (store: () => Record<string, unknown>) => ({
  get: async (k: string) => (k in store() ? { [k]: store()[k] } : {}),
  set: async (o: object) => { Object.assign(store(), o); },
  remove: async (k: string) => { delete store()[k]; },
});
beforeEach(() => {
  for (const k of Object.keys(local)) delete local[k];
  session = { 'nostru:session': { pubkey: ME, hex: KEY } };
  vi.stubGlobal('chrome', { storage: { local: area(() => local), session: area(() => session) } });
});

it('keeps what was begun, readable only while the account is open', async () => {
  await saveFeedback(ME, 'an idea');
  expect(JSON.stringify(local)).not.toContain('an idea');
  expect(await getFeedback(ME)).toBe('an idea');
  session = {};
  expect(await getFeedback(ME)).toBe('');
  await saveFeedback(ME, 'lost'); // nothing to encrypt it with
  session = { 'nostru:session': { pubkey: ME, hex: KEY } };
  expect(await getFeedback(ME)).toBe('an idea');
  await saveFeedback(ME, '');
  expect(local[feedbackKey(ME)]).toBeUndefined();
});
