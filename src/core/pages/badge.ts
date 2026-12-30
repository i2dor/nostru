import { NO_NEWS, type News } from '../notify/news';
import { countText } from '../store/unread';
import { pageKey } from './address';
import { getPageCounts } from './cache';

const UNREAD = '#dc2626';
const COMMENTS = '#15803d';

const icon = (name: string) => ({ 16: `/icon/${name}16.png`, 32: `/icon/${name}32.png` });

// The Nostru icon says in red how much is new for the user, with a sign for its kind. Without news it says in green how
// many comments the page of this tab has. With news a green dot stands for them. The words that show when the mouse
// rests on the icon name everything.
export async function showBadge(tab: Pick<chrome.tabs.Tab, 'id' | 'url'>, pubkey: string | null, news: News = NO_NEWS): Promise<void> {
  if (tab.id === undefined) return;
  const key = pubkey ? pageKey(tab.url) : null;
  const comments = key && pubkey ? (await getPageCounts(pubkey))[key] ?? 0 : 0;
  const words = [...news.words, ...(comments ? [`${countText(comments)} ${comments === 1 ? 'comment' : 'comments'} on this page`] : [])];
  const name = news.sign ? `sign/${news.sign}-${comments ? 'on-page-' : ''}` : comments ? 'sign/comments-' : '';
  await Promise.all([
    chrome.action.setBadgeText({ tabId: tab.id, text: countText(news.count || comments) }),
    chrome.action.setBadgeBackgroundColor({ tabId: tab.id, color: news.count ? UNREAD : COMMENTS }),
    chrome.action.setIcon({ tabId: tab.id, path: icon(name) }),
    chrome.action.setTitle({ tabId: tab.id, title: ['Nostru', ...words].join('\n') }),
  ]);
}

export async function showBadges(pubkey: string | null, news: News = NO_NEWS): Promise<void> {
  const tabs = await chrome.tabs.query({ active: true });
  await Promise.all(tabs.map(tab => showBadge(tab, pubkey, news).catch(() => { /* the tab was closed */ })));
}
