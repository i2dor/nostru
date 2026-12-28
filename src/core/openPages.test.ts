import { describe, it, expect, vi, beforeEach } from 'vitest';

let contexts: { documentUrl?: string; tabId: number; windowId: number }[] = [];
const create = vi.fn(async () => ({}));
const updateTab = vi.fn(async () => ({}));
const updateWindow = vi.fn(async () => ({}));

vi.stubGlobal('chrome', {
  runtime: {
    getURL: (path: string) => `chrome-extension://abc/${path}`,
    ContextType: { TAB: 'TAB' },
    getContexts: vi.fn(async () => contexts),
  },
  tabs: { create, update: updateTab },
  windows: { update: updateWindow },
});

import { openInTab } from './openPages';

beforeEach(() => { contexts = []; vi.clearAllMocks(); });

describe('openInTab', () => {
  it('opens a tab when none is open, also when the welcome page is', async () => {
    contexts = [{ documentUrl: 'chrome-extension://abc/welcome.html', tabId: 5, windowId: 1 }];
    await openInTab();
    expect(create).toHaveBeenCalledWith({ url: 'chrome-extension://abc/app.html' });
    expect(updateTab).not.toHaveBeenCalled();
  });

  it('goes to the tab that is already open', async () => {
    contexts = [{ documentUrl: 'chrome-extension://abc/app.html', tabId: 7, windowId: 2 }];
    await openInTab();
    expect(create).not.toHaveBeenCalled();
    expect(updateTab).toHaveBeenCalledWith(7, { active: true });
    expect(updateWindow).toHaveBeenCalledWith(2, { focused: true });
  });
});
