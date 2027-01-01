import { openInTab } from '../openPages';
import { keepGif } from '../store/gifs';
import { getOpenIn, getPageComments, getRightClick, setOpenIn } from '../store/settings';
import { asksPage, clipFrom, lookInPage, saveClip } from './clip';
import { askForPage } from './goPage';

export const MENU_TITLE = 'Post on Nostr with Nostru';
export const GIF_TITLE = 'Keep this GIF in Nostru';
export const COMMENT_TITLE = 'Comment on this page';
export const PANEL_TITLE = 'Open Nostru in the side panel from now on';
export const TAB_TITLE = 'Open Nostru in a tab from now on';
// The name of the entry says where Nostru opens. Chrome opens the side panel only at once after the click, so there
// is no time to look into the settings then.
const IN_PANEL = 'nostru:clip:panel';
const IN_TAB = 'nostru:clip:tab';
const GIF = 'nostru:gif';
const COMMENT = 'nostru:comment';
const COMMENT_ICON = 'nostru:comment:icon';
const TO_PANEL = 'nostru:open:panel';
const TO_TAB = 'nostru:open:tab';
const WEB = ['http://*/*', 'https://*/*'];
const GIF_PLACES = ['https://*/*.gif', 'https://*/*.gif?*', 'https://*/*.GIF', 'https://*.giphy.com/*.webp*'];

let last: Promise<void> = Promise.resolve();

const create = (entry: chrome.contextMenus.CreateProperties) => new Promise<void>(resolve => {
  chrome.contextMenus.create(entry, () => { void chrome.runtime.lastError; resolve(); });
});

export function applyClipMenu(): Promise<void> {
  last = last.catch(() => { /* the next one starts anyway */ }).then(async () => {
    const [on, openIn, comments] = await Promise.all([getRightClick(), getOpenIn(), getPageComments()]);
    await chrome.contextMenus.removeAll();
    if (on) {
      await create({
        id: openIn === 'tab' ? IN_TAB : IN_PANEL,
        title: MENU_TITLE,
        contexts: ['page', 'selection', 'link', 'image', 'video'],
        documentUrlPatterns: WEB,
      });
      if (comments) await create({ id: COMMENT, title: COMMENT_TITLE, contexts: ['page', 'selection'], documentUrlPatterns: WEB });
    }
    // On the icon: the page with its comments next to it, whatever a click on the icon opens, and a quick way to change that
    await create({ id: COMMENT_ICON, title: COMMENT_TITLE, contexts: ['action'] });
    await create({ id: openIn === 'tab' ? TO_PANEL : TO_TAB, title: openIn === 'tab' ? PANEL_TITLE : TAB_TITLE, contexts: ['action'] });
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
  if (!tab) return;
  // Chrome opens the side panel only at once after the click, so the rest comes after
  const panel = () => { chrome.sidePanel.open({ windowId: tab.windowId }).catch(() => { /* the icon opens it too */ }); };
  if (click.menuItemId === COMMENT || click.menuItemId === COMMENT_ICON) {
    panel();
    void askForPage(tab.windowId);
    return;
  }
  if (click.menuItemId === TO_PANEL) { panel(); void setOpenIn('panel'); return; }
  if (click.menuItemId === TO_TAB) { void setOpenIn('tab').then(openInTab); return; }
  if (click.menuItemId !== IN_PANEL && click.menuItemId !== IN_TAB) return;
  const inPanel = click.menuItemId === IN_PANEL;
  if (inPanel) panel();
  const clip = clipFrom(click, tab, inPanel ? 'panel' : 'tab');
  if (!clip) return;
  const saved = asksPage(clip, click) ? lookInPage(clip, click, tab).then(saveClip) : saveClip(clip);
  saved
    .then(() => (inPanel ? undefined : openInTab()))
    .catch(() => { /* nothing was posted, the user can try again */ });
}
