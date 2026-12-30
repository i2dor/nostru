import { readRules, type FeedRules } from '../feed/rules';

export const FEED_RULES_KEY = 'nostru:feedRules';

export async function getFeedRules(): Promise<FeedRules> {
  return readRules((await chrome.storage.local.get(FEED_RULES_KEY))[FEED_RULES_KEY]);
}

export async function setFeedRules(patch: Partial<FeedRules>): Promise<FeedRules> {
  const rules = readRules({ ...(await getFeedRules()), ...patch });
  await chrome.storage.local.set({ [FEED_RULES_KEY]: rules });
  return rules;
}
