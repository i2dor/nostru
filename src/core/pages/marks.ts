import { getMarkPages } from '../store/settings';
import { pageKey } from './address';
import { getPageCache, getPageMarks } from './cache';
import { MARK_STYLE, marksOn, paintMarks, type Mark } from './highlights';
import { visiblePeople } from './refresh';

// Colors the marks in a tab, and scrolls to one of them. False when the page does not have that one, or lets nobody in.
export async function paint(tabId: number, marks: Mark[], show = ''): Promise<boolean> {
  try {
    await chrome.scripting.insertCSS({ target: { tabId }, css: MARK_STYLE });
    const [answer] = await chrome.scripting.executeScript({ target: { tabId }, func: paintMarks, args: [marks, show] });
    return answer?.result === true;
  } catch {
    return false;
  }
}

// By itself, only when the user turned that on, and only on a page where someone from the network marked something:
// a site can find out that its words were colored.
export async function markTab(tab: Pick<chrome.tabs.Tab, 'id' | 'url'>, pubkey: string | null): Promise<void> {
  const key = pageKey(tab.url);
  if (tab.id === undefined || !pubkey || !key || !(await getMarkPages()) || !(await getPageMarks(pubkey))[key]) return;
  const [cache, people] = await Promise.all([getPageCache(pubkey), visiblePeople(pubkey)]);
  await paint(tab.id, marksOn(cache?.events ?? [], tab.url, people));
}

export async function markTabs(pubkey: string | null): Promise<void> {
  if (!pubkey || !(await getMarkPages())) return;
  await Promise.all((await chrome.tabs.query({ active: true })).map(tab => markTab(tab, pubkey)));
}
