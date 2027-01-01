import { NO_NEWS, type News, type Sign } from '../notify/news';
import { countText } from '../store/unread';
import { pageKey } from './address';
import { getPageCounts } from './cache';

const SEVERAL = '#dc2626';
const COLORS: Record<Sign, string> = { message: '#7c3aed', zap: '#d86a05', answer: '#2563eb', reaction: '#db2777', repost: '#0e7490' };
const STROKES = 3; // of the N

// The pictures in public/icon/news: up to three kinds, in the order of news.ts, and then the page with comments
export function iconFor(kinds: Sign[], page: boolean): Record<string, string> {
  const name = [...(kinds.length > 1 ? kinds.slice(0, STROKES) : []), ...(page ? ['page'] : [])].join('-');
  return name ? { 32: `/icon/news/${name}.png` } : { 16: '/icon/16.png', 32: '/icon/32.png' };
}

// The number on the Nostru icon says how much is new for the user, in the color of its kind. News of several kinds make
// it red, and each stroke of the N takes the color of one kind. Comments on the page of this tab are no news for the user
// and would not go away after a look at the notifications, so they get no number but a green edge around the N.
// The words that show when the mouse rests on the icon name everything.
export async function showBadge(tab: Pick<chrome.tabs.Tab, 'id' | 'url'>, pubkey: string | null, news: News = NO_NEWS): Promise<void> {
  if (tab.id === undefined) return;
  const key = pubkey ? pageKey(tab.url) : null;
  const comments = key && pubkey ? (await getPageCounts(pubkey))[key] ?? 0 : 0;
  const words = [...news.words, ...(comments ? [`${countText(comments)} ${comments === 1 ? 'comment' : 'comments'} on this page`] : [])];
  await Promise.all([
    chrome.action.setBadgeText({ tabId: tab.id, text: countText(news.count) }),
    chrome.action.setBadgeBackgroundColor({ tabId: tab.id, color: news.kinds.length === 1 ? COLORS[news.kinds[0]] : SEVERAL }),
    chrome.action.setBadgeTextColor({ tabId: tab.id, color: '#ffffff' }),
    chrome.action.setIcon({ tabId: tab.id, path: iconFor(news.kinds, comments > 0) }),
    chrome.action.setTitle({ tabId: tab.id, title: ['Nostru', ...words].join('\n') }),
  ]);
}

export async function showBadges(pubkey: string | null, news: News = NO_NEWS): Promise<void> {
  const tabs = await chrome.tabs.query({ active: true });
  await Promise.all(tabs.map(tab => showBadge(tab, pubkey, news).catch(() => { /* the tab was closed */ })));
}
