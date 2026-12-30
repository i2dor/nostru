import { openInTab } from '../openPages';
import { keepGif } from '../store/gifs';
import { getOpenIn, getRightClick } from '../store/settings';
import { asksPage, clipFrom, lookInPage, saveClip } from './clip';

export const MENU_TITLE = 'Post on Nostr with Nostru';
export const GIF_TITLE = 'Keep this GIF in Nostru';
// The name of the entry says where Nostru opens. Chrome opens the side panel only at once after the click, so there
// is no time to look into the settings then.
const IN_PANEL = 'nostru:clip:panel';
const IN_TAB = 'nostru:clip:tab';
const GIF = 'nostru:gif';
const GIF_PLACES = ['https://*/*.gif', 'https://*/*.gif?*', 'https://*/*.GIF', 'https://*.giphy.com/*.webp*'];

let last: Promise<void> = Promise.resolve();

const create = (entry: chrome.contextMenus.CreateProperties) => new Promise<void>(resolve => {
  chrome.contextMenus.create(entry, () => { void chrome.runtime.lastError; resolve(); });
});

export function applyClipMenu(): Promise<void> {
  last = last.catch(() => { /* the next one starts anyway */ }).then(async () => {
    const [on, openIn] = await Promise.all([getRightClick(), getOpenIn()]);
    await chrome.contextMenus.removeAll();
    if (on) {
      await create({
        id: openIn === 'tab' ? IN_TAB : IN_PANEL,
        title: MENU_TITLE,
        contexts: ['page', 'selection', 'link', 'image', 'video'],
        documentUrlPatterns: ['http://*/*', 'https://*/*'],
      });
    }
    // Only on GIFs, those in Nostru's own posts included
    await create({ id: GIF, title: GIF_TITLE, contexts: ['image'], targetUrlPatterns: GIF_PLACES });
  });
  return last;
}

export function clipClicked(click: chrome.contextMenus.OnClickData, tab: chrome.tabs.Tab | undefined): void {
  if (click.menuItemId === GIF) {
    void keepGif(click.srcUrl).then(kept => {
      chrome.notifications.create(`gif-${Date.now()}`, {
        type: 'basic', iconUrl: chrome.runtime.getURL('icon/48.png'), title: 'Nostru',
        message: kept ? 'The GIF is in your collection.' : 'Nostru could not keep this GIF.',
      });
    }).catch(() => { /* the user can try again */ });
    return;
  }
  if (!tab || (click.menuItemId !== IN_PANEL && click.menuItemId !== IN_TAB)) return;
  const inPanel = click.menuItemId === IN_PANEL;
  // Before anything that takes time, or Chrome no longer counts it as an answer to the click
  if (inPanel) chrome.sidePanel.open({ windowId: tab.windowId }).catch(() => { /* the icon opens it too, and the clip waits */ });
  const clip = clipFrom(click, tab, inPanel ? 'panel' : 'tab');
  if (!clip) return;
  const saved = asksPage(clip, click) ? lookInPage(clip, click, tab).then(saveClip) : saveClip(clip);
  saved
    .then(() => (inPanel ? undefined : openInTab()))
    .catch(() => { /* nothing was posted, the user can try again */ });
}
