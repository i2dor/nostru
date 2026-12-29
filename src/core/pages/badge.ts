import { pageKey } from './address';
import { getPageCounts } from './cache';

// The number of comments on the page of a tab, on the Nostru icon. Without a number the icon is as always.
export async function showBadge(tab: Pick<chrome.tabs.Tab, 'id' | 'url'>, pubkey: string | null): Promise<void> {
  if (tab.id === undefined) return;
  const key = pubkey ? pageKey(tab.url) : null;
  const count = key && pubkey ? (await getPageCounts(pubkey))[key] ?? 0 : 0;
  await chrome.action.setBadgeText({ tabId: tab.id, text: count === 0 ? '' : count > 99 ? '99+' : String(count) });
}

export async function showBadges(pubkey: string | null): Promise<void> {
  await chrome.action.setBadgeBackgroundColor({ color: '#7c3aed' });
  const tabs = await chrome.tabs.query({ active: true });
  await Promise.all(tabs.map(tab => showBadge(tab, pubkey).catch(() => { /* the tab was closed */ })));
}
