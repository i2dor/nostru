import { askForPage } from './clip/goPage';

// Opens Nostru in a tab, or goes to the tab that is already open.
// It is an ordinary tab: Chrome's own new tab page stays as it is.
export async function openInTab(): Promise<void> {
  const url = chrome.runtime.getURL('app.html');
  const contexts = await chrome.runtime.getContexts({ contextTypes: [chrome.runtime.ContextType.TAB] });
  const open = contexts.find(c => c.documentUrl?.startsWith(url) && c.tabId >= 0);
  if (!open) {
    await chrome.tabs.create({ url });
    return;
  }
  await chrome.tabs.update(open.tabId, { active: true });
  await chrome.windows.update(open.windowId, { focused: true });
}

// Next to the web pages of this window. Only as an answer to a click.
export async function openPanel(): Promise<number | undefined> {
  const { id } = await chrome.windows.getCurrent();
  if (id !== undefined) await chrome.sidePanel.open({ windowId: id }).catch(() => { /* the Nostru icon opens it too */ });
  return id;
}

// A web page with its comments next to it, from the side panel or from a tab
export async function openWithComments(url: string): Promise<void> {
  const id = await openPanel();
  await chrome.tabs.create({ url, windowId: id });
  if (id !== undefined) await askForPage(id);
}

export async function openUpdate(how: '' | 'done' | 'again' = ''): Promise<void> {
  await chrome.tabs.create({ url: chrome.runtime.getURL(`update.html${how && `#${how}`}`) });
}

export async function openWelcome(): Promise<void> {
  await chrome.tabs.create({ url: chrome.runtime.getURL('welcome.html') });
}
