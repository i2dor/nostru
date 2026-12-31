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

export async function openUpdate(how: '' | 'done' | 'again' = ''): Promise<void> {
  await chrome.tabs.create({ url: chrome.runtime.getURL(`update.html${how && `#${how}`}`) });
}

export async function openWelcome(): Promise<void> {
  await chrome.tabs.create({ url: chrome.runtime.getURL('welcome.html') });
}
