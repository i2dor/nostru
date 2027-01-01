import { describe, it, expect, vi, beforeEach } from 'vitest';

const { settings, saveClip, openInTab } = vi.hoisted(() => ({ settings: { on: true, openIn: 'panel', comments: false }, saveClip: vi.fn(async (_clip: unknown) => {}), openInTab: vi.fn(async () => {}) }));
vi.mock('../store/settings', () => ({ getRightClick: async () => settings.on, getOpenIn: async () => settings.openIn, getPageComments: async () => settings.comments, setOpenIn: async (where: string) => { settings.openIn = where; } }));
vi.mock('../openPages', () => ({ openInTab }));
const { keepGif } = vi.hoisted(() => ({ keepGif: vi.fn(async (_address?: string) => true) }));
vi.mock('../store/gifs', () => ({ keepGif }));
vi.mock('./clip', async importOriginal => ({ ...await importOriginal<typeof import('./clip')>(), saveClip }));

let entries: { id: string; title: string }[] = [];
const open = vi.fn(async () => {});
const session: Record<string, unknown> = {};
vi.stubGlobal('chrome', {
  runtime: { getURL: (path: string) => path },
  notifications: { create: vi.fn() },
  sidePanel: { open },
  storage: { session: { set: async (values: object) => { Object.assign(session, values); }, get: async () => session, remove: async (key: string) => { delete session[key]; } } },
  contextMenus: {
    removeAll: vi.fn(async () => { entries = []; }),
    create: vi.fn((entry: { id: string; title: string }, done: () => void) => { entries.push(entry); done(); }),
  },
});

import { takeAskForPage } from './goPage';
import { COMMENT_TITLE, GIF_TITLE, MENU_TITLE, PANEL_TITLE, TAB_TITLE, applyClipMenu, clipClicked } from './menu';

const click = (menuItemId: string) => ({ menuItemId, pageUrl: 'https://a.test/', editable: false }) as unknown as chrome.contextMenus.OnClickData;
const tab = { windowId: 7, title: 'A' } as chrome.tabs.Tab;

beforeEach(() => { vi.clearAllMocks(); entries = []; settings.on = true; settings.openIn = 'panel'; settings.comments = false; });

describe('the right-click menu', () => {
  it('has one entry for posts and one for GIFs, also when it is set up twice at once', async () => {
    await Promise.all([applyClipMenu(), applyClipMenu()]);
    expect(entries.map(e => e.title)).toEqual([MENU_TITLE, COMMENT_TITLE, TAB_TITLE, GIF_TITLE]);
    settings.on = false;
    await applyClipMenu();
    expect(entries.map(e => e.title)).toEqual([COMMENT_TITLE, TAB_TITLE, GIF_TITLE]);
  });

  it('opens the comments of the page next to it, also for those who use a tab', async () => {
    Object.assign(settings, { openIn: 'tab', comments: true });
    await applyClipMenu();
    expect(entries.map(e => e.title)).toEqual([MENU_TITLE, COMMENT_TITLE, COMMENT_TITLE, PANEL_TITLE, GIF_TITLE]);
    clipClicked(click(entries[2].id), tab);
    expect(open).toHaveBeenCalledWith({ windowId: 7 });
    expect(await takeAskForPage(8)).toBe(false); // another window
    expect(await takeAskForPage(7)).toBe(true);
    expect(await takeAskForPage(7)).toBe(false);
    expect(openInTab).not.toHaveBeenCalled();
    expect(settings.openIn).toBe('tab');
  });

  it('changes at once what a click on the icon opens', async () => {
    settings.openIn = 'tab';
    await applyClipMenu();
    clipClicked(click(entries.find(e => e.title === PANEL_TITLE)!.id), tab);
    expect(open).toHaveBeenCalledWith({ windowId: 7 });
    await vi.waitFor(() => expect(settings.openIn).toBe('panel'));
    await applyClipMenu();
    clipClicked(click(entries.find(e => e.title === TAB_TITLE)!.id), tab);
    await vi.waitFor(() => expect(openInTab).toHaveBeenCalled());
    expect(settings.openIn).toBe('tab');
  });

  it('keeps a GIF, says so, and opens nothing', async () => {
    clipClicked({ ...click('nostru:gif'), srcUrl: 'https://a.test/cat.gif' }, undefined); // also in Nostru's own panel
    await vi.waitFor(() => expect(chrome.notifications.create).toHaveBeenCalled());
    expect(keepGif).toHaveBeenCalledWith('https://a.test/cat.gif');
    expect(open).not.toHaveBeenCalled();
    expect(saveClip).not.toHaveBeenCalled();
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
