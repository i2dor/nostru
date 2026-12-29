import { describe, it, expect, vi, beforeEach } from 'vitest';

const { settings, saveClip, openInTab } = vi.hoisted(() => ({ settings: { on: true, openIn: 'panel' }, saveClip: vi.fn(async (_clip: unknown) => {}), openInTab: vi.fn(async () => {}) }));
vi.mock('../store/settings', () => ({ getRightClick: async () => settings.on, getOpenIn: async () => settings.openIn }));
vi.mock('../openPages', () => ({ openInTab }));
vi.mock('./clip', async importOriginal => ({ ...await importOriginal<typeof import('./clip')>(), saveClip }));

let entries: { id: string; title: string }[] = [];
const open = vi.fn(async () => {});
vi.stubGlobal('chrome', {
  runtime: {},
  sidePanel: { open },
  contextMenus: {
    removeAll: vi.fn(async () => { entries = []; }),
    create: vi.fn((entry: { id: string; title: string }, done: () => void) => { entries.push(entry); done(); }),
  },
});

import { MENU_TITLE, applyClipMenu, clipClicked } from './menu';

const click = (menuItemId: string) => ({ menuItemId, pageUrl: 'https://a.test/', editable: false }) as unknown as chrome.contextMenus.OnClickData;
const tab = { windowId: 7, title: 'A' } as chrome.tabs.Tab;

beforeEach(() => { vi.clearAllMocks(); entries = []; settings.on = true; settings.openIn = 'panel'; });

describe('the right-click menu', () => {
  it('has one entry, also when it is set up twice at once, and none when turned off', async () => {
    await Promise.all([applyClipMenu(), applyClipMenu()]);
    expect(entries.map(e => e.title)).toEqual([MENU_TITLE]);
    settings.on = false;
    await applyClipMenu();
    expect(entries).toEqual([]);
  });

  it('opens the side panel at once, before anything else', async () => {
    await applyClipMenu();
    clipClicked(click(entries[0].id), tab);
    expect(open).toHaveBeenCalledWith({ windowId: 7 });
    expect(saveClip.mock.calls[0][0]).toMatchObject({ surface: 'panel', windowId: 7, page: 'https://a.test/' });
    await Promise.resolve();
    expect(openInTab).not.toHaveBeenCalled();
  });

  it('opens a tab for those who chose it', async () => {
    settings.openIn = 'tab';
    await applyClipMenu();
    clipClicked(click(entries[0].id), tab);
    await vi.waitFor(() => expect(openInTab).toHaveBeenCalled());
    expect(open).not.toHaveBeenCalled();
    expect(saveClip.mock.calls[0][0]).toMatchObject({ surface: 'tab' });
  });

  it('takes the description of a picture along', async () => {
    Object.assign(chrome, { scripting: { executeScript: vi.fn(async () => [{ result: 'A cat' }]) } });
    clipClicked({ ...click('nostru:clip:panel'), mediaType: 'image', srcUrl: 'https://a.test/cat.png' }, { ...tab, id: 5 });
    expect(open).toHaveBeenCalled(); // without waiting for the page
    await vi.waitFor(() => expect(saveClip).toHaveBeenCalled());
    expect(saveClip.mock.calls[0][0]).toMatchObject({ picture: 'https://a.test/cat.png', alt: 'A cat' });
  });

  it('leaves clicks on other entries alone', () => {
    clipClicked(click('other'), tab);
    clipClicked(click('nostru:clip:panel'), undefined);
    expect(saveClip).not.toHaveBeenCalled();
    expect(open).not.toHaveBeenCalled();
  });
});
