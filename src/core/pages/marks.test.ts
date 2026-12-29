import { beforeEach, describe, expect, it, vi } from 'vitest';

const state = vi.hoisted(() => ({ on: true, marks: {} as Record<string, number> }));
vi.mock('../store/settings', () => ({ getMarkPages: async () => state.on }));
vi.mock('./cache', () => ({
  getPageMarks: async () => state.marks,
  getPageCache: async () => ({ at: 1, events: [{ id: 'x', pubkey: 'friend', kind: 9802, created_at: 1, content: 'words', tags: [['r', 'https://news.test/a']] }] }),
}));
vi.mock('./refresh', () => ({ visiblePeople: async () => new Set(['friend']) }));

import { markTab, paint } from './marks';

const executeScript = vi.fn(async (_script: { args?: unknown[] }) => [{ result: true }]);
const tab = { id: 7, url: 'https://news.test/a' };

beforeEach(() => {
  state.on = true;
  state.marks = { 'news.test/a': 1 };
  executeScript.mockClear();
  vi.stubGlobal('chrome', { scripting: { insertCSS: async () => {}, executeScript } });
});

describe('coloring by itself', () => {
  it('puts the highlights of the network on their page', async () => {
    await markTab(tab, 'me');
    expect(executeScript.mock.calls[0][0].args).toEqual([[{ id: 'x', text: 'words', context: '' }], '']);
  });

  it('leaves a page alone when it is off, without an account and where nobody marked anything', async () => {
    await markTab({ id: 7, url: 'https://news.test/b' }, 'me');
    await markTab(tab, null);
    state.on = false;
    await markTab(tab, 'me');
    expect(executeScript).not.toHaveBeenCalled();
  });

  it('says when the page lets nobody in', async () => {
    expect(await paint(7, [], 'x')).toBe(true);
    executeScript.mockRejectedValueOnce(new Error('no access'));
    expect(await paint(7, [], 'x')).toBe(false);
  });
});
